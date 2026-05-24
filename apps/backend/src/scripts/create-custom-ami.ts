import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '../../.env') });
config({ path: resolve(process.cwd(), '.env') });

import {
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
  DescribeInstancesCommand,
  CreateImageCommand,
  DescribeImagesCommand
} from '@aws-sdk/client-ec2';

const REGION = process.env.AWS_REGION || 'eu-central-1';
const ec2 = new EC2Client({
  region: REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

const BASE_AMI = 'ami-0faab6bdbac9486fb'; // Ubuntu 24.04 LTS (eu-central-1)
const INSTANCE_TYPE = 't3.small';

async function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function run() {
  console.log('🚀 Starting Automated Custom AMI Builder...');

  const subnetId = process.env.AWS_SUBNET_ID;
  const securityGroup = process.env.AWS_SECURITY_GROUP_ID;

  if (!subnetId || !securityGroup) {
    console.error('❌ Missing AWS_SUBNET_ID or AWS_SECURITY_GROUP_ID in .env');
    process.exit(1);
  }

  // The UserData script installs everything, then shuts down the instance.
  // We know it's done when the instance reaches "stopped" state.
  const userData = `#!/bin/bash
exec > >(tee -i /var/log/ami-build.log)
exec 2>&1
set -e

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a

# Disable needrestart prompts
if [ -f /etc/needrestart/needrestart.conf ]; then
  sed -i 's/#$nrconf{restart} = '"'"'i'"'"';/$nrconf{restart} = '"'"'a'"'"';/g' /etc/needrestart/needrestart.conf || true
fi

echo "Updating system..."
apt-get update
apt-get upgrade -y

echo "Installing system dependencies..."
apt-get install -y curl wget jq tar gzip openjdk-21-jre-headless screen unzip nodejs npm

echo "Setting up Agent Directory..."
mkdir -p /home/ubuntu/agent
cd /home/ubuntu/agent

echo "Installing Socket.IO client..."
npm init -y
npm install socket.io-client

chown -R ubuntu:ubuntu /home/ubuntu/agent

echo "✅ AMI Preparation Complete. Shutting down instance to signal completion..."
shutdown -h now
`;

  console.log('🛠️  Launching temporary builder EC2 instance...');
  const runRes = await ec2.send(new RunInstancesCommand({
    ImageId: BASE_AMI,
    InstanceType: INSTANCE_TYPE,
    MinCount: 1,
    MaxCount: 1,
    UserData: Buffer.from(userData).toString('base64'),
    NetworkInterfaces: [{
      DeviceIndex: 0,
      AssociatePublicIpAddress: true,
      SubnetId: subnetId,
      Groups: [securityGroup],
    }],
    TagSpecifications: [{
      ResourceType: 'instance',
      Tags: [{ Key: 'Name', Value: 'SheryCraft-AMI-Builder-Temp' }]
    }]
  }));

  const instanceId = runRes.Instances?.[0]?.InstanceId;
  if (!instanceId) {throw new Error('Failed to launch builder instance.');}

  console.log(`✅ Instance ${instanceId} launched!`);
  console.log('⏳ Waiting for instance to install dependencies and shut down (this usually takes 3-5 minutes)...');

  // Poll until instance is stopped
  while (true) {
    const desc = await ec2.send(new DescribeInstancesCommand({ InstanceIds: [instanceId] }));
    const state = desc.Reservations?.[0]?.Instances?.[0]?.State?.Name;
    
    if (state === 'stopped') {
      console.log('✅ Instance has stopped! Dependencies are installed.');
      break;
    } else if (state === 'terminated') {
      console.error('❌ Instance was unexpectedly terminated!');
      process.exit(1);
    }
    
    process.stdout.write('.');
    await delay(10000); // Poll every 10s
  }
  console.log('');

  console.log('📸 Creating AMI snapshot...');
  const imageName = `SheryCraft-Base-AMI-${Date.now()}`;
  const imageRes = await ec2.send(new CreateImageCommand({
    InstanceId: instanceId,
    Name: imageName,
    Description: 'Custom AMI with Java 21, Node.js, and Agent pre-installed',
    NoReboot: true // Instance is already stopped, no need to reboot
  }));

  const imageId = imageRes.ImageId;
  if (!imageId) {throw new Error('Failed to create Image.');}

  console.log(`✅ Image creation triggered: ${imageId}`);
  console.log('⏳ Waiting for AMI to become available (this takes a few minutes)...');

  // Poll until image is available
  while (true) {
    const desc = await ec2.send(new DescribeImagesCommand({ ImageIds: [imageId] }));
    const state = desc.Images?.[0]?.State;
    
    if (state === 'available') {
      console.log(`✅ AMI ${imageId} is now AVAILABLE!`);
      break;
    } else if (state === 'failed') {
      console.error('❌ AMI creation failed!');
      process.exit(1);
    }
    
    process.stdout.write('.');
    await delay(10000);
  }
  console.log('');

  console.log('🧹 Terminating temporary builder instance...');
  await ec2.send(new TerminateInstancesCommand({ InstanceIds: [instanceId] }));
  console.log(`✅ Instance ${instanceId} terminated.`);

  console.log('\n🎉 ============================================== 🎉');
  console.log(`   SUCCESS! Your new custom AMI is:`);
  console.log(`   👉 ${imageId} 👈`);
  console.log('🎉 ============================================== 🎉\n');
}

run().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
