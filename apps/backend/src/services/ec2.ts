import { EC2Client, RunInstancesCommand } from '@aws-sdk/client-ec2';
import crypto from 'crypto';
import { ServerModel, type ServerDocument } from '../db/models/Server.model.js';
import { ImageModel } from '../db/models/Image.model.js';
import { ConfigModel } from '../db/models/Config.model.js';
import { TIER_SPECS, type ServerTier } from '@sherycraft/shared-types';

const ec2Client = new EC2Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

export async function provisionServer(
  server: ServerDocument,
  tier: ServerTier
): Promise<ServerDocument> {
  // Generate Agent Secret
  const agentSecret = crypto.randomBytes(32).toString('hex');
  server.agentSecret = agentSecret;
  server.status = 'instance_booting';
  await server.save();

  const spec = TIER_SPECS[tier];
  if (!spec) {
    throw new Error(`Invalid tier: ${tier}`);
  }

  // Find associated Config
  const config = await ConfigModel.findById(server.config);
  if (!config) {
    throw new Error('Config not found for server');
  }

  // Lookup Base Image
  const baseImage = await ImageModel.findOne({
    loader: config.loader,
    mincraftversion: config.mincraftversion,
  });

  // Construct Manifest Payload to hash
  const manifestPayload = {
    serverId: server._id.toString(),
    configId: server.config.toString(),
    loader: config.loader,
    mincraftversion: config.mincraftversion,
    imageUrl: baseImage ? baseImage.pixxoUrl : null,
    backupUrl: server.backupUrl || null,
  };

  const manifestHash = crypto.createHash('sha256').update(JSON.stringify(manifestPayload)).digest('hex');

  // Build UserData script
  const userDataScript = `#!/bin/bash
export SERVER_ID="${server._id.toString()}"
export CONFIG_ID="${server.config.toString()}"
export AGENT_SECRET="${agentSecret}"
export MANIFEST_HASH="${manifestHash}"
${baseImage ? `export IMAGE_URL="${baseImage.pixxoUrl}"` : ''}
${server.backupUrl ? `export BACKUP_URL="${server.backupUrl}"` : ''}
export API_URL="${process.env.API_URL || 'https://api.sherycraft.gg'}"
export WS_URL="${process.env.WS_URL || 'wss://api.sherycraft.gg'}"
  
# Launch agent (assuming it's installed on the AMI)
systemctl restart sherycraft-agent || true
`;

  const userDataBase64 = Buffer.from(userDataScript).toString('base64');

  const runCmd = new RunInstancesCommand({
    ImageId: process.env.AWS_AMI_ID, // Your base AMI
    InstanceType: spec.instanceType as any,
    MinCount: 1,
    MaxCount: 1,
    SubnetId: process.env.AWS_SUBNET_ID,
    SecurityGroupIds: process.env.AWS_SECURITY_GROUP_ID ? [process.env.AWS_SECURITY_GROUP_ID] : undefined,
    UserData: userDataBase64,
    TagSpecifications: [
      {
        ResourceType: 'instance',
        Tags: [
          { Key: 'Name', Value: `SheryCraft-Server-${server._id.toString()}` },
          { Key: 'ServerId', Value: server._id.toString() },
          { Key: 'Environment', Value: process.env.NODE_ENV || 'production' },
        ],
      },
    ],
  });

  try {
    const response = await ec2Client.send(runCmd);
    const instance = response.Instances?.[0];

    if (!instance || !instance.InstanceId) {
      throw new Error('Failed to create EC2 instance: No instance returned');
    }

    server.instanceId = instance.InstanceId;
    server.ip = instance.PublicIpAddress || undefined; // Note: Public IP might not be instantly available on boot
    await server.save();

    return server;
  } catch (error) {
    console.error('EC2 Provisioning failed:', error);
    server.status = 'error';
    server.save().catch(console.error);
    throw error;
  }
}
