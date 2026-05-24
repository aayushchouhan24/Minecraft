import {
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
  StartInstancesCommand,
  StopInstancesCommand,
  RebootInstancesCommand,
  DescribeInstancesCommand,
  _InstanceType,
  type Instance,
} from '@aws-sdk/client-ec2';
import { Route53Client, ChangeResourceRecordSetsCommand, ListResourceRecordSetsCommand } from '@aws-sdk/client-route-53';
import type { ServerTier } from '@sherycraft/shared-types';
import { TIER_SPECS } from '@sherycraft/shared-types';
import { signAgentToken } from '@sherycraft/auth-utils';

// ============================================================
// AWS EC2 Orchestration Service (eu-central-1)
// Dynamically provisions and manages game server instances
// ============================================================

let ec2Client: EC2Client | null = null;
let route53Client: Route53Client | null = null;

function getEC2(): EC2Client {
  if (ec2Client) {
    return ec2Client;
  }
  ec2Client = new EC2Client({
    region: process.env.AWS_REGION ?? 'eu-central-1',
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  });
  return ec2Client;
}

function getRoute53(): Route53Client {
  if (route53Client) {
    return route53Client;
  }
  route53Client = new Route53Client({
    region: process.env.AWS_REGION ?? 'eu-central-1',
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  });
  return route53Client;
}

export async function updateRoute53Record(domain: string, ip: string): Promise<void> {
  const zoneId = process.env.ROUTE53_ZONE_ID;
  if (!zoneId) {
    console.warn('⚠️ ROUTE53_ZONE_ID not configured. Skipping DNS update.');
    return;
  }

  const client = getRoute53();
  const command = new ChangeResourceRecordSetsCommand({
    HostedZoneId: zoneId,
    ChangeBatch: {
      Changes: [
        {
          Action: 'UPSERT',
          ResourceRecordSet: {
            Name: domain,
            Type: 'A',
            TTL: 30,
            ResourceRecords: [{ Value: ip }],
          },
        },
      ],
    },
  });

  try {
    await client.send(command);
    console.log(`✅ Updated Route53: ${domain} -> ${ip}`);
  } catch (err) {
    console.error(`❌ Failed to update Route53 for ${domain}:`, err);
  }
}

export async function deleteRoute53Record(domain: string, ip: string): Promise<void> {
  const zoneId = process.env.ROUTE53_ZONE_ID;
  if (!zoneId) {
    console.warn('⚠️ ROUTE53_ZONE_ID not configured. Skipping DNS delete.');
    return;
  }

  const client = getRoute53();
  const command = new ChangeResourceRecordSetsCommand({
    HostedZoneId: zoneId,
    ChangeBatch: {
      Changes: [
        {
          Action: 'DELETE',
          ResourceRecordSet: {
            Name: domain,
            Type: 'A',
            TTL: 30,
            ResourceRecords: [{ Value: ip }],
          },
        },
      ],
    },
  });

  try {
    await client.send(command);
    console.log(`✅ Deleted Route53 record: ${domain} -> ${ip}`);
  } catch (err) {
    console.error(`❌ Failed to delete Route53 record for ${domain}:`, err);
  }
}

export async function checkDomainInUseRoute53(domain: string): Promise<boolean> {
  const zoneId = process.env.ROUTE53_ZONE_ID;
  if (!zoneId) {
    console.warn('⚠️ ROUTE53_ZONE_ID not configured. Skipping Route53 availability check.');
    return false;
  }

  const client = getRoute53();
  const command = new ListResourceRecordSetsCommand({
    HostedZoneId: zoneId,
    StartRecordName: domain,
    MaxItems: 1,
  });

  try {
    const res = await client.send(command);
    if (res.ResourceRecordSets && res.ResourceRecordSets.length > 0) {
      const record = res.ResourceRecordSets[0];
      // Route53 records end with a dot, e.g. "sub.domain.com."
      const recordName = record.Name ? record.Name.replace(/\.$/, '') : '';
      const targetDomain = domain.replace(/\.$/, '');
      if (recordName === targetDomain) {
        return true;
      }
    }
    return false;
  } catch (err) {
    console.error(`❌ Failed to check Route53 for ${domain}:`, err);
    return false;
  }
}

// ------ JVM Flag Generator (dynamic, no hardcoding) ------

export function generateJVMFlags(tierRamGb: number, vcpu: number, playerCount: number, serverType: string, modulesCount: number): string[] {
  const heap = `${tierRamGb}G`;
  const g1NewSize = playerCount > 50 ? '40' : '30';

  const flags = [
    `-Xms${heap}`,
    `-Xmx${heap}`,
    `-XX:+UseG1GC`,
    `-XX:+ParallelRefProcEnabled`,
    `-XX:MaxGCPauseMillis=200`,
    `-XX:+UnlockExperimentalVMOptions`,
    `-XX:+DisableExplicitGC`,
    `-XX:+AlwaysPreTouch`,
    `-XX:G1NewSizePercent=${g1NewSize}`,
    `-XX:G1MaxNewSizePercent=50`,
    `-XX:G1HeapRegionSize=${tierRamGb >= 16 ? '16M' : '8M'}`,
    `-XX:G1ReservePercent=20`,
    `-XX:G1HeapWastePercent=5`,
    `-XX:G1MixedGCCountTarget=4`,
    `-XX:InitiatingHeapOccupancyPercent=15`,
    `-XX:G1MixedGCLiveThresholdPercent=90`,
    `-XX:G1RSetUpdatingPauseTimePercent=5`,
    `-XX:SurvivorRatio=32`,
    `-XX:+PerfDisableSharedMem`,
    `-XX:MaxTenuringThreshold=1`,
  ];

  if (vcpu >= 8) {
    flags.push(`-XX:ConcGCThreads=${Math.floor(vcpu / 4)}`);
    flags.push(`-XX:ParallelGCThreads=${Math.floor(vcpu / 2)}`);
  }

  if (modulesCount > 0) {
    flags.push(`-XX:MaxDirectMemorySize=${Math.floor(tierRamGb / 4)}G`);
  }

  flags.push(`-Dusing.aikars.flags=https://mcflags.emc.gs`);
  flags.push(`-Daikars.new.flags=true`);
  return flags;
}

// ------ User data script for EC2 instances ------
// Ephemeral Server Architecture:
//   /server-runtime  — immutable (mods, plugins, server.jar, libraries)
//   /server-data     — mutable  (worlds, configs, playerdata — backed up)
//   /server          — working  (merged view for Minecraft)

function buildUserDataScript(
  serverId: string,
  tier: ServerTier,
  playerCount: number,
  minecraftVersion: string,
  runtime: string,
  javaVersion: string,
  modules: string[]
): string {
  const spec = TIER_SPECS[tier];
  const ramGb = parseInt(spec.ram, 10);
  const jvmFlags = generateJVMFlags(ramGb, spec.vcpu, playerCount, runtime, modules.length).join(' ');

  const backendUrl = (process.env.API_URL || 'https://minecraft.aayushchouhan.in').replace(/\/$/, '');
  const agentToken = signAgentToken(serverId);

  const script = `#!/bin/bash
exec > >(tee -i /home/ubuntu/setup.log)
exec 2>&1

set -e
export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a

BACKEND_LOG_URL="${backendUrl}/api/agent/${serverId}/log"

# Stream a single line to the frontend console
function send_log() {
  local msg="$1"
  curl -s -X POST -H "Content-Type: application/json" \\
    -d "$(jq -nc --arg msg "$msg" '{"line": ($msg + "\\n")}')" \\
    "$BACKEND_LOG_URL" > /dev/null 2>&1 || true
}

# report_status STATUS_CODE "Human Readable Message"
function report_status() {
  local status_code="$1"
  local status_msg="$2"
  send_log "[STATUS] $status_code: $status_msg"
  curl -s -X POST -H "Content-Type: application/json" \\
    -d "$(jq -nc --arg status "$status_code" --arg msg "$status_msg" '{"status": $status, "statusMessage": $msg}')" \\
    "${backendUrl}/api/agent/${serverId}/status" > /dev/null || true
}

# Stream setup.log to frontend in real-time via background tail
(
  # Trap termination to kill child processes
  trap 'kill 0' EXIT
  sleep 1
  tail -n +1 -F /home/ubuntu/setup.log 2>/dev/null | while IFS= read -r logline; do
    curl -s -X POST -H "Content-Type: application/json" \\
      -d "$(jq -nc --arg msg "$logline" '{"line": ($msg + "\\n")}')" \\
      "$BACKEND_LOG_URL" < /dev/null > /dev/null 2>&1 || true
  done
) &
LOG_STREAMER_PID=$!

send_log "[BOOT] Starting SheryCraft Ephemeral Server Provisioning..."

report_status "instance_booting" "EC2 instance is booting..."

# System dependencies (Java, Node, jq, screen, zstd) are already baked into the Custom AMI!
echo "[BOOT] Verifying pre-installed dependencies..."
java -version 2>&1 || true
node --version || true
jq --version || true

# Verify zstd is available, install if missing
if ! command -v zstd &> /dev/null; then
  echo "[BOOT] zstd not found! Installing failsafe..."
  apt-get update -y > /dev/null 2>&1 || true
  apt-get install -y zstd > /dev/null 2>&1 || true
fi

if command -v zstd &> /dev/null; then
  echo "[BOOT] zstd compression available."
  COMPRESSION="zstd"
else
  echo "[WARNING] zstd installation failed! Falling back to gzip."
  COMPRESSION="gzip"
fi

NODE_VER=$(node -v 2>/dev/null | cut -d'v' -f2 | cut -d'.' -f1 || echo "0")
if [ "$NODE_VER" -lt 18 ]; then
  echo "[WARNING] Node.js is < v18! The AMI was not baked correctly!"
fi

if [ "${javaVersion}" == "25" ]; then
  echo "[BOOT] Starting with Java 25."
fi

report_status "fetching_manifest" "Fetching server configuration..."

# ============================================================
# Ephemeral Directory Layout
# ============================================================
RUNTIME_DIR="/home/ubuntu/server-runtime"
DATA_DIR="/home/ubuntu/server-data"
SERVER_DIR="/home/ubuntu/server"

mkdir -p $RUNTIME_DIR $DATA_DIR $SERVER_DIR
mkdir -p $RUNTIME_DIR/mods $RUNTIME_DIR/plugins
chown -R ubuntu:ubuntu $RUNTIME_DIR $DATA_DIR $SERVER_DIR

echo "[MANIFEST] Fetching from ${backendUrl}/api/agent/${serverId}/manifest"
MANIFEST=$(curl -s -f "${backendUrl}/api/agent/${serverId}/manifest" || echo "")

if [ -z "$MANIFEST" ]; then
  echo "[ERROR] CRITICAL: Failed to fetch manifest from backend (${backendUrl})."
  report_status "provision_failed" "Cannot reach backend — check API_URL."
  exit 1
fi

echo "[MANIFEST] Fetched successfully."

CORE_JAR=$(echo $MANIFEST | jq -r '.runtime.serverJar')
BACKUP_URL=$(echo $MANIFEST | jq -r '.backupUrl')
MC_VERSION=$(echo $MANIFEST | jq -r '.minecraft.version')
RUNTIME=$(echo $MANIFEST | jq -r '.runtime.type')
BACKUP_COMPRESSION=$(echo $MANIFEST | jq -r '.backupCompression // "gzip"')

echo "[MANIFEST] MC Version: $MC_VERSION | Runtime: $RUNTIME"

# Platform detection
PLATFORM="paper"
if [[ "$RUNTIME" == *"forge"* ]]; then PLATFORM="forge"; fi
if [[ "$RUNTIME" == *"neoforge"* ]] || [[ "$RUNTIME" == *"arclight"* ]]; then PLATFORM="neoforge"; fi

# ============================================================
# 1. RESTORE MUTABLE DATA (from Pixxo backup)
# ============================================================
if [ "$BACKUP_URL" != "null" ] && [ "$BACKUP_URL" != "" ]; then
  report_status "restoring_backup" "Restoring world data from backup..."
  echo "[BACKUP] Downloading backup from Pixxo..."
  curl -s -L -o /home/ubuntu/backup.tar.zst "$BACKUP_URL"

  if [ -s /home/ubuntu/backup.tar.zst ]; then
    echo "[BACKUP] Extracting mutable data to $DATA_DIR..."
    cd $DATA_DIR

    # Try zstd first, fall back to gzip
    if [ "$BACKUP_COMPRESSION" == "zstd" ] && command -v zstd &> /dev/null; then
      tar --zstd -xf /home/ubuntu/backup.tar.zst 2>/dev/null || \\
        tar -xzf /home/ubuntu/backup.tar.zst 2>/dev/null || \\
        echo "[BACKUP] WARNING: Failed to extract backup. Starting fresh."
    else
      tar -xzf /home/ubuntu/backup.tar.zst 2>/dev/null || \\
        echo "[BACKUP] WARNING: Failed to extract backup. Starting fresh."
    fi

    rm -f /home/ubuntu/backup.tar.zst
    echo "[BACKUP] World data restored successfully."
  else
    echo "[BACKUP] ERROR: Downloaded backup is empty or invalid. Starting fresh."
    rm -f /home/ubuntu/backup.tar.zst
  fi
else
  echo "[BACKUP] No backup found. Starting fresh server."
fi

# ============================================================
# 2. DOWNLOAD IMMUTABLE RUNTIME (server.jar)
# ============================================================
cd $RUNTIME_DIR

if [ ! -f "server.jar" ]; then
  report_status "installing_runtime" "Downloading Minecraft $MC_VERSION ($RUNTIME)..."
  echo "[RUNTIME] Downloading server jar from $CORE_JAR"
  wget -qO server.jar "$CORE_JAR"
  echo "[RUNTIME] Server jar downloaded."
else
  echo "[RUNTIME] server.jar already exists. Skipping download."
fi

# ============================================================
# 3. DOWNLOAD MODS (immutable, from manifest)
# ============================================================
MODS_COUNT=$(echo $MANIFEST | jq '.mods | length')
if [ "$MODS_COUNT" -gt 0 ] && [ "$MODS_COUNT" != "null" ]; then
  report_status "downloading_mods" "Downloading $MODS_COUNT mod(s)..."
  for i in $(seq 0 $(($MODS_COUNT - 1))); do
    MOD_URL=$(echo $MANIFEST | jq -r ".mods[$i].url")
    MOD_NAME=$(echo $MANIFEST | jq -r ".mods[$i].name")
    if [ "$MOD_URL" == "null" ] || [ "$MOD_URL" == "" ]; then
      echo "[MODS] Resolving $MOD_NAME..."
      MOD_NAME_ENCODED=$(echo "$MOD_NAME" | jq -Rr '@uri')
      RESOLVED=$(curl -s -f "${backendUrl}/api/agent/resolve-module?name=\${MOD_NAME_ENCODED}&type=mod&mcVersion=\${MC_VERSION}&platform=\${PLATFORM}" || echo "")
      MOD_URL=$(echo $RESOLVED | jq -r '.data.url' || echo "")
      RESOLVED_FILENAME=$(echo $RESOLVED | jq -r '.data.filename' || echo "")
    else
      RESOLVED_FILENAME=""
    fi
    if [ "$MOD_URL" != "null" ] && [ "$MOD_URL" != "" ]; then
      FILE_NAME=$RESOLVED_FILENAME
      if [ "$FILE_NAME" == "null" ] || [ "$FILE_NAME" == "" ]; then
        FILE_NAME=$MOD_NAME
        if [[ ! "$FILE_NAME" == *".jar" ]]; then FILE_NAME="\${MOD_NAME}.jar"; fi
      fi
      echo "[MODS] Downloading $FILE_NAME..."
      wget -qO "$RUNTIME_DIR/mods/$FILE_NAME" "$MOD_URL" || echo "[MODS] Failed to download $FILE_NAME"
      if [ -f "$RUNTIME_DIR/mods/$FILE_NAME" ]; then
        if ! unzip -q -t "$RUNTIME_DIR/mods/$FILE_NAME" >/dev/null 2>&1; then
          echo "[MODS] Warning: $FILE_NAME is corrupt or not a valid JAR. Deleting."
          rm -f "$RUNTIME_DIR/mods/$FILE_NAME"
        fi
      fi
    fi
  done
fi

# ============================================================
# 4. DOWNLOAD PLUGINS (immutable, from manifest)
# ============================================================
PLUGINS_COUNT=$(echo $MANIFEST | jq '.plugins | length')
if [ "$PLUGINS_COUNT" -gt 0 ] && [ "$PLUGINS_COUNT" != "null" ]; then
  report_status "downloading_plugins" "Downloading $PLUGINS_COUNT plugin(s)..."
  for i in $(seq 0 $(($PLUGINS_COUNT - 1))); do
    PLUGIN_URL=$(echo $MANIFEST | jq -r ".plugins[$i].url")
    PLUGIN_NAME=$(echo $MANIFEST | jq -r ".plugins[$i].name")
    if [ "$PLUGIN_URL" == "null" ] || [ "$PLUGIN_URL" == "" ]; then
      echo "[PLUGINS] Resolving $PLUGIN_NAME..."
      PLUGIN_NAME_ENCODED=$(echo "$PLUGIN_NAME" | jq -Rr '@uri')
      RESOLVED=$(curl -s -f "${backendUrl}/api/agent/resolve-module?name=\${PLUGIN_NAME_ENCODED}&type=plugin&mcVersion=\${MC_VERSION}&platform=\${PLATFORM}" || echo "")
      PLUGIN_URL=$(echo $RESOLVED | jq -r '.data.url' || echo "")
      RESOLVED_FILENAME=$(echo $RESOLVED | jq -r '.data.filename' || echo "")
    else
      RESOLVED_FILENAME=""
    fi
    if [ "$PLUGIN_URL" != "null" ] && [ "$PLUGIN_URL" != "" ]; then
      FILE_NAME=$RESOLVED_FILENAME
      if [ "$FILE_NAME" == "null" ] || [ "$FILE_NAME" == "" ]; then
        FILE_NAME=$PLUGIN_NAME
        if [[ ! "$FILE_NAME" == *".jar" ]]; then FILE_NAME="\${PLUGIN_NAME}.jar"; fi
      fi
      echo "[PLUGINS] Downloading $FILE_NAME..."
      wget -qO "$RUNTIME_DIR/plugins/$FILE_NAME" "$PLUGIN_URL" || echo "[PLUGINS] Failed to download $FILE_NAME"
      if [ -f "$RUNTIME_DIR/plugins/$FILE_NAME" ]; then
        if ! unzip -q -t "$RUNTIME_DIR/plugins/$FILE_NAME" >/dev/null 2>&1; then
          echo "[PLUGINS] Warning: $FILE_NAME is corrupt or not a valid JAR. Deleting."
          rm -f "$RUNTIME_DIR/plugins/$FILE_NAME"
        fi
      fi
    fi
  done
fi

# ============================================================
# 5. MERGE: Runtime + Data → Working Directory
# ============================================================
report_status "writing_server_files" "Merging runtime and data..."
echo "[MERGE] Building working server directory..."

# Copy immutable runtime files into working dir
cp -a $RUNTIME_DIR/* $SERVER_DIR/ 2>/dev/null || true

# Overlay mutable data on top (worlds, configs, playerdata)
if [ "$(ls -A $DATA_DIR 2>/dev/null)" ]; then
  cp -a $DATA_DIR/* $SERVER_DIR/ 2>/dev/null || true
  echo "[MERGE] Restored mutable data overlay."
fi

# Ensure plugin data dirs from backup are merged into the plugin directory
if [ -d "$DATA_DIR/plugins" ]; then
  # Merge plugin data (yml, json, db, data dirs) without overwriting JARs
  for plugin_dir in $DATA_DIR/plugins/*/; do
    if [ -d "$plugin_dir" ]; then
      plugin_name=$(basename "$plugin_dir")
      mkdir -p "$SERVER_DIR/plugins/$plugin_name"
      cp -a "$plugin_dir"* "$SERVER_DIR/plugins/$plugin_name/" 2>/dev/null || true
    fi
  done
  # Copy top-level plugin config files
  for f in $DATA_DIR/plugins/*.yml $DATA_DIR/plugins/*.json $DATA_DIR/plugins/*.db; do
    if [ -f "$f" ]; then
      cp -a "$f" "$SERVER_DIR/plugins/" 2>/dev/null || true
    fi
  done
fi

# Write essential configs if they don't exist (fresh server)
if [ ! -f "$SERVER_DIR/eula.txt" ]; then
  echo "eula=true" > $SERVER_DIR/eula.txt
fi
if [ ! -f "$SERVER_DIR/server.properties" ]; then
  echo "online-mode=false" > $SERVER_DIR/server.properties
fi

chown -R ubuntu:ubuntu $SERVER_DIR $DATA_DIR $RUNTIME_DIR

# Store compression method for the agent to use during backup
echo "$COMPRESSION" > /home/ubuntu/.backup_compression

# ============================================================
# 6. START MINECRAFT
# ============================================================
report_status "starting_minecraft" "Starting Minecraft server engine..."
echo "[MINECRAFT] Launching $RUNTIME on Minecraft $MC_VERSION..."

# Generate start.sh for the Agent to execute
cat << 'EOF' > $SERVER_DIR/start.sh
#!/bin/bash
EOF

if [[ "$RUNTIME" == *"forge"* ]] || [[ "$RUNTIME" == *"neoforge"* ]] || [[ "$RUNTIME" == *"arclight"* ]]; then
  echo "[MINECRAFT] Running installer phase for $RUNTIME..."
  su - ubuntu -c "cd $SERVER_DIR && java -Xmx2G -jar server.jar --installServer"
  echo "${jvmFlags}" > $SERVER_DIR/user_jvm_args.txt
  if [ -f "$SERVER_DIR/run.sh" ]; then
    chmod +x $SERVER_DIR/run.sh
    echo "exec sh run.sh" >> $SERVER_DIR/start.sh
  else
    echo "exec java ${jvmFlags} -jar server.jar --nogui" >> $SERVER_DIR/start.sh
  fi
else
  echo "exec java ${jvmFlags} -jar server.jar --nogui" >> $SERVER_DIR/start.sh
fi

chmod +x $SERVER_DIR/start.sh
chown ubuntu:ubuntu $SERVER_DIR/start.sh

# ============================================================
# 7. WRITE & START AGENT
# ============================================================
report_status "starting_agent" "Starting backend agent..."
echo "[AGENT] Setting up agent..."
mkdir -p /home/ubuntu/agent
cd /home/ubuntu/agent

echo "[AGENT] Downloading agent script..."
curl -s "${backendUrl}/api/agent/${serverId}/script" -o /home/ubuntu/agent/agent.js
npm init -y > /dev/null 2>&1
npm install socket.io-client > /dev/null 2>&1

# Install PM2 as root (Fall back if not baked into AMI)
if ! command -v pm2 &> /dev/null; then
  echo "[AGENT] Installing PM2 globally..."
  npm install -g pm2
fi

cat > /home/ubuntu/agent.sh << 'EOF'
#!/bin/bash
cd /home/ubuntu/agent
pm2 start agent.js --name "sherycraft-agent" --exp-backoff-restart-delay=100 --max-memory-restart 300M
pm2 save
pm2 startup ubuntu -u ubuntu --hp /home/ubuntu || true
EOF

chmod +x /home/ubuntu/agent.sh
chown -R ubuntu:ubuntu /home/ubuntu/agent
chown ubuntu:ubuntu /home/ubuntu/agent.sh

# Run agent setup as ubuntu user and log output
su - ubuntu -c "bash /home/ubuntu/agent.sh" >> /home/ubuntu/setup.log 2>&1

echo "[BOOT] Ephemeral server bootstrap completed successfully."

# Kill the HTTP log streamer — the Node agent will take over via WebSocket
kill $LOG_STREAMER_PID 2>/dev/null || true
`;

  return Buffer.from(script).toString('base64');
}

// ------ Provision a new EC2 instance ------

export interface ProvisionResult {
  ec2InstanceId: string;
  publicIp: string;
}

export async function provisionServer(
  serverId: string,
  tier: ServerTier,
  playerCount = 20,
  amiId: string | undefined, // SheryCraft Custom AMI (Pre-installed Java/Node/Agent)
  minecraftVersion = '1.20.1',
  runtime = 'arclight',
  javaVersion = '21',
  modules: string[] = [],
  domain?: string
): Promise<ProvisionResult> {
  const spec = TIER_SPECS[tier];
  const ec2 = getEC2();

  // Dynamically resolve AMI based on Java Version if undefined
  const finalAmiId = amiId || process.env[`AWS_AMI_JAVA_${javaVersion}`] || process.env.AWS_CUSTOM_AMI_ID || 'ami-0d04bc1444713439e';

  const subnetId = process.env.AWS_SUBNET_ID;       // from SheryCraft-VPC
  const securityGroup = process.env.AWS_SECURITY_GROUP_ID; // SheryCraft-SG

  if (!subnetId || !securityGroup) {
    throw new Error('AWS_SUBNET_ID or AWS_SECURITY_GROUP_ID is missing from environment variables. EC2 requires a Subnet and Security Group to provision.');
  }

  console.log(`[AWS] Provisioning ${serverId} on EC2...`, { tier, finalAmiId, subnetId, securityGroup, minecraftVersion, javaVersion });

  const result = await ec2.send(
    new RunInstancesCommand({
      ImageId: finalAmiId,
      InstanceType: spec.instanceType as _InstanceType,
      MinCount: 1,
      MaxCount: 1,
      UserData: buildUserDataScript(serverId, tier, playerCount, minecraftVersion, runtime, javaVersion, modules),
      NetworkInterfaces: [
        {
          DeviceIndex: 0,
          AssociatePublicIpAddress: true,
          SubnetId: subnetId,
          Groups: [securityGroup],
        }
      ],
      TagSpecifications: [
        {
          ResourceType: 'instance',
          Tags: [
            { Key: 'Name', Value: `sherycraft-${serverId}` },
            { Key: 'Platform', Value: 'SheryCraft' },
            { Key: 'ServerId', Value: serverId },
            { Key: 'Tier', Value: tier },
          ],
        },
      ],
    })
  );

  const instance = result.Instances?.[0];
  const instanceId = instance?.InstanceId;
  if (!instanceId) {
    throw new Error('EC2 instance creation failed — no InstanceId returned');
  }

  // Wait for the instance to get a Public IP
  let publicIp = instance.PublicIpAddress;
  let attempts = 0;
  while (!publicIp && attempts < 15) {
    attempts++;
    await new Promise(r => setTimeout(r, 2000));
    const desc = await ec2.send(new DescribeInstancesCommand({ InstanceIds: [instanceId] }));
    publicIp = desc.Reservations?.[0]?.Instances?.[0]?.PublicIpAddress;
  }

  // Update Route53 dynamically with the exact ephemeral public IP
  if (publicIp && domain) {
    await updateRoute53Record(domain, publicIp);
  }

  return {
    ec2InstanceId: instanceId,
    publicIp: publicIp || '',
  };
}

// ------ Terminate an EC2 instance ------

export async function terminateServer(ec2InstanceId: string): Promise<void> {
  await getEC2().send(
    new TerminateInstancesCommand({ InstanceIds: [ec2InstanceId] })
  );
}

// ------ Start/Stop EC2 instance ------

export async function startServer(ec2InstanceId: string): Promise<void> {
  try {
    await getEC2().send(new StartInstancesCommand({ InstanceIds: [ec2InstanceId] }));
  } catch (error: any) {
    if (error?.Code === 'IncorrectInstanceState') {
      console.log(`[AWS] Ignored start for ${ec2InstanceId} (already starting/running)`);
      return;
    }
    throw error;
  }
}

export async function stopServer(ec2InstanceId: string): Promise<void> {
  await getEC2().send(new StopInstancesCommand({ InstanceIds: [ec2InstanceId] }));
}

export async function rebootServer(ec2InstanceId: string): Promise<void> {
  await getEC2().send(new RebootInstancesCommand({ InstanceIds: [ec2InstanceId] }));
}

// ------ Describe instance ------

export async function describeInstance(ec2InstanceId: string): Promise<Instance | null> {
  const result = await getEC2().send(
    new DescribeInstancesCommand({ InstanceIds: [ec2InstanceId] })
  );
  return result.Reservations?.[0]?.Instances?.[0] ?? null;
}
