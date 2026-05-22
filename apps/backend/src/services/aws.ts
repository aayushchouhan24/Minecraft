import {
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
  StartInstancesCommand,
  StopInstancesCommand,
  DescribeInstancesCommand,
  _InstanceType,
  type Instance,
} from '@aws-sdk/client-ec2';
import type { ServerTier } from '@sherycraft/shared-types';
import { TIER_SPECS } from '@sherycraft/shared-types';

// ============================================================
// AWS EC2 Orchestration Service (eu-central-1)
// Dynamically provisions and manages game server instances
// ============================================================

let ec2Client: EC2Client | null = null;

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

// ------ JVM Flag Generator (dynamic, no hardcoding) ------

export function generateJVMFlags(tierRamGb: number, playerCount: number): string[] {
  const heap = `${tierRamGb}G`;
  const g1NewSize = playerCount > 50 ? '40' : '30';

  return [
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
    `-XX:G1HeapRegionSize=16M`,
    `-XX:G1ReservePercent=20`,
    `-XX:G1HeapWastePercent=5`,
    `-XX:G1MixedGCCountTarget=4`,
    `-XX:InitiatingHeapOccupancyPercent=15`,
    `-XX:G1MixedGCLiveThresholdPercent=90`,
    `-XX:G1RSetUpdatingPauseTimePercent=5`,
    `-XX:SurvivorRatio=32`,
    `-XX:+PerfDisableSharedMem`,
    `-XX:MaxTenuringThreshold=1`,
    `-Dusing.aikars.flags=https://mcflags.emc.gs`,
    `-Daikars.new.flags=true`,
  ];
}

// ------ User data script for EC2 instances ------

function buildUserDataScript(serverId: string, tier: ServerTier, playerCount: number, minecraftVersion: string, runtime: string): string {
  const spec = TIER_SPECS[tier];
  const ramGb = parseInt(spec.ram, 10);
  const jvmFlags = generateJVMFlags(ramGb, playerCount).join(' ');

  const baseDomain = process.env.BASE_DOMAIN ?? 'aayushchouhan.in';

  let dockerImage = 'ghcr.io/sherycraft/arclight-server:latest';
  if (runtime === 'vanilla') {
    dockerImage = 'itzg/minecraft-server';
  }

  const script = `#!/bin/bash
set -e

# SheryCraft Game Server Bootstrap
# Server: ${serverId}
# Tier: ${tier} | RAM: ${spec.ram}GB | vCPU: ${spec.vcpu}

apt-get update -y
apt-get install -y docker.io curl wget unzip

systemctl start docker
systemctl enable docker

# Pull the game server image
docker pull ${dockerImage}

# Create server data volume
mkdir -p /server_data_${serverId}/{core,modules,mods,plugins,config,runtime,cache,logs,backups,generated,auth}

# Write server manifest placeholder
cat > /server_data_${serverId}/manifest.json << 'EOF'
{"id":"${serverId}","tier":"${tier}","domain":"${serverId}.${baseDomain}"}
EOF

# Write start script
cat > /server_data_${serverId}/start.sh << 'EOF'
#!/bin/bash
java ${jvmFlags} -jar /server_data_${serverId}/server.jar nogui
EOF
chmod +x /server_data_${serverId}/start.sh

# Start container
docker run -d \\
  --name sherycraft-${serverId} \\
  --memory="${spec.ram}g" \\
  --cpus="${spec.vcpu}" \\
  ${runtime === 'vanilla' ? '-e TYPE=VANILLA -e VERSION="${minecraftVersion}" -e EULA=TRUE' : '-e MC_VERSION="${minecraftVersion}"'} \\
  -v /server_data_${serverId}:/data \\
  -p 25565:25565 \\
  --restart unless-stopped \\
  ${dockerImage}

echo "✅ SheryCraft server ${serverId} started"
`;

  return Buffer.from(script).toString('base64');
}

// ------ Provision a new EC2 instance ------

export interface ProvisionResult {
  ec2InstanceId: string;
  ec2PublicIp?: string;
}

export async function provisionServer(
  serverId: string,
  tier: ServerTier,
  playerCount = 20,
  amiId = 'ami-0faab6bdbac9486fb', // Ubuntu 24.04 eu-central-1
  minecraftVersion = '1.20.1',
  runtime = 'arclight'
): Promise<ProvisionResult> {
  const spec = TIER_SPECS[tier];
  const ec2 = getEC2();

  const subnetId      = process.env.AWS_SUBNET_ID;       // from SheryCraft-VPC
  const securityGroup = process.env.AWS_SECURITY_GROUP_ID; // SheryCraft-SG

  if (!subnetId || !securityGroup) {
    throw new Error('AWS_SUBNET_ID or AWS_SECURITY_GROUP_ID is missing from environment variables. EC2 requires a Subnet and Security Group to provision.');
  }

  console.log(`[AWS] Provisioning ${serverId} on EC2...`, { tier, amiId, subnetId, securityGroup, minecraftVersion });

  const result = await ec2.send(
    new RunInstancesCommand({
      ImageId: amiId,
      InstanceType: spec.instanceType as _InstanceType,
      MinCount: 1,
      MaxCount: 1,
      UserData: buildUserDataScript(serverId, tier, playerCount, minecraftVersion, runtime),
      ...(subnetId        && { SubnetId: subnetId }),
      ...(securityGroup   && { SecurityGroupIds: [securityGroup] }),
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
  if (!instance?.InstanceId) {
    throw new Error('EC2 instance creation failed — no InstanceId returned');
  }

  return {
    ec2InstanceId: instance.InstanceId,
    ec2PublicIp: instance.PublicIpAddress,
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

// ------ Describe instance ------

export async function describeInstance(ec2InstanceId: string): Promise<Instance | null> {
  const result = await getEC2().send(
    new DescribeInstancesCommand({ InstanceIds: [ec2InstanceId] })
  );
  return result.Reservations?.[0]?.Instances?.[0] ?? null;
}
