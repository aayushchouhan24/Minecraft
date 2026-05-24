import { EC2Client, RunInstancesCommand, DescribeInstancesCommand, CreateImageCommand, DescribeImagesCommand, TerminateInstancesCommand } from '@aws-sdk/client-ec2';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../../../.env') });

const ec2 = new EC2Client({
  region: process.env.AWS_REGION || 'ap-south-1', // Update default if needed
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!
  }
});

const BASE_AMI = process.env.AWS_AMI_JAVA_8 || 'ami-01d84b8fbcf2df6a3';
const SUBNET_ID = process.env.AWS_SUBNET_ID;
const SG_ID = process.env.AWS_SECURITY_GROUP_ID;

const JAVA_VERSIONS = [21, 25];

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

async function waitForState(instanceId: string, desiredState: string) {
  process.stdout.write(`Waiting for instance ${instanceId} to reach ${desiredState} `);
  while (true) {
    const res = await ec2.send(new DescribeInstancesCommand({ InstanceIds: [instanceId] }));
    const state = res.Reservations?.[0].Instances?.[0].State?.Name;
    if (state === desiredState) {
      console.log(`nInstance reached ${desiredState}.`);
      break;
    }
    process.stdout.write('.');
    await delay(5000);
  }
}

async function waitForImage(imageId: string) {
  process.stdout.write(`Waiting for image ${imageId} to become available `);
  while (true) {
    const res = await ec2.send(new DescribeImagesCommand({ ImageIds: [imageId] }));
    const state = res.Images?.[0].State;
    if (state === 'available') {
      console.log(`nImage ${imageId} is available.`);
      break;
    }
    if (state === 'failed') {
      throw new Error(`Image creation failed for ${imageId}`);
    }
    process.stdout.write('.');
    await delay(10000);
  }
}

function buildUserData(javaVersion: number) {
  return Buffer.from(`#!/bin/bash
exec > >(tee -i /var/log/ami-setup.log)
exec 2>&1
set -e
export DEBIAN_FRONTEND=noninteractive

# Update Node.js to 20
apt-get remove -y libnode-dev
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

# Install correct Java version
apt-get install -y wget apt-transport-https gnupg
wget -qO - https://packages.adoptium.net/artifactory/api/gpg/key/public | gpg --dearmor | tee /etc/apt/trusted.gpg.d/adoptium.gpg > /dev/null
echo "deb https://packages.adoptium.net/artifactory/deb $(awk -F= '/^VERSION_CODENAME/{print$2}' /etc/os-release) main" | tee /etc/apt/sources.list.d/adoptium.list
apt-get update
apt-get install -y temurin-${javaVersion}-jdk

# Pre-install PM2 to save even more time
npm install -g pm2

# Shutdown to signal completion
shutdown -h now
`).toString('base64');
}

async function main() {
  if (!SUBNET_ID || !SG_ID) {
    throw new Error("Missing AWS_SUBNET_ID or AWS_SECURITY_GROUP_ID in .env");
  }

  console.log("🚀 Starting SheryCraft AMI Builder Pipeline");
  const amiResults: Record<number, string> = {};

  for (const java of JAVA_VERSIONS) {
    console.log(`n================================`);
    console.log(`Building AMI for Java ${java}...`);
    console.log(`================================`);
    
    // 1. Launch Builder Instance
    const runRes = await ec2.send(new RunInstancesCommand({
      ImageId: BASE_AMI,
      InstanceType: 't3.small',
      MinCount: 1,
      MaxCount: 1,
      UserData: buildUserData(java),
      NetworkInterfaces: [{
        DeviceIndex: 0,
        AssociatePublicIpAddress: true,
        SubnetId: SUBNET_ID,
        Groups: [SG_ID]
      }],
      TagSpecifications: [{
        ResourceType: 'instance',
        Tags: [{ Key: 'Name', Value: `SheryCraft-AMI-Builder-Java${java}` }]
      }]
    }));

    const instanceId = runRes.Instances![0].InstanceId!;
    console.log(`Launched Builder Instance: ${instanceId}`);

    // 2. Wait for it to install everything and stop
    console.log(`Waiting for installation to complete and instance to shut down... (Takes ~3-5 mins)`);
    await waitForState(instanceId, 'stopped');

    // 3. Create AMI
    const imageName = `SheryCraft-Base-Java${java}-${Date.now()}`;
    console.log(`Creating AMI ${imageName}...`);
    const imgRes = await ec2.send(new CreateImageCommand({
      InstanceId: instanceId,
      Name: imageName,
      Description: `Pre-baked SheryCraft server AMI with Node 20, PM2, and Java ${java}`
    }));
    
    const imageId = imgRes.ImageId!;
    console.log(`AMI ID generated: ${imageId}`);
    amiResults[java] = imageId;

    // 4. Terminate Builder Instance
    console.log(`Cleaning up Builder Instance ${instanceId}...`);
    await ec2.send(new TerminateInstancesCommand({ InstanceIds: [instanceId] }));
    console.log('Builder instance terminated.');

    // 5. Wait for Image to be available
    console.log('Waiting for AWS to snapshot the image volume...');
    await waitForImage(imageId);
    
    console.log(`✅ Java ${java} AMI Ready: ${imageId}`);
  }

  console.log("n🎉 All AMIs built successfully! Add these to your apps/backend/.env file:n");
  for (const [java, id] of Object.entries(amiResults)) {
    console.log(`AWS_AMI_JAVA_${java}=${id}`);
  }
}

main().catch(console.error);
