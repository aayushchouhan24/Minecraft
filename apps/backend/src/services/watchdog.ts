import { ServerModel } from '../db/models/Server.model.js';
import { EC2Client, TerminateInstancesCommand, DescribeInstancesCommand } from '@aws-sdk/client-ec2';
import { redisClient } from '../websocket/redis.js';

const ec2Client = new EC2Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const PREFIX = 'sherycraft:server';

export async function runWatchdog() {
  try {
    // 1. Agent Startup Deadline (e.g. EC2 booted but never authenticated)
    // Find servers that have been 'instance_booting' for more than 10 minutes
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const bootingServers = await ServerModel.find({
      status: 'instance_booting',
      updatedAt: { $lt: tenMinutesAgo }
    });

    for (const server of bootingServers) {
      console.warn(`[Watchdog] Server ${server._id} missed agent startup deadline. Terminating.`);
      await terminateDeadInstance(server, 'Failed to start agent (Systemd/Boot error)');
    }

    // 2. 3-Phase Provision Watchdog
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    const provisioningServers = await ServerModel.find({
      status: { $in: ['fetching_manifest', 'provisioning'] },
      updatedAt: { $lt: fifteenMinutesAgo }
    });

    for (const server of provisioningServers) {
      // Phase 1: Mark suspected_dead
      console.log(`[Watchdog] Server ${server._id} suspected dead during provisioning.`);
      
      // Phase 2: Ping / Check Live Status
      const liveStatus = await redisClient.get(`${PREFIX}:${server._id}:status`);
      const lastHeartbeat = await redisClient.get(`${PREFIX}:${server._id}:heartbeat`);
      
      const isActuallyAlive = lastHeartbeat && (Date.now() - parseInt(lastHeartbeat) < 60000); // Heartbeat within last 60s
      
      if (!isActuallyAlive) {
        // Phase 3: Terminate
        console.error(`[Watchdog] Server ${server._id} confirmed dead during provisioning. Terminating.`);
        await terminateDeadInstance(server, 'Provisioning stalled and agent unresponsive');
      } else {
        console.log(`[Watchdog] Server ${server._id} is still alive in Redis. False alarm.`);
        // Update Mongo so it doesn't get flagged again immediately
        server.updatedAt = new Date();
        await server.save();
      }
    }
  } catch (error) {
    console.error('[Watchdog Error]', error);
  }
}

async function terminateDeadInstance(server: any, reason: string) {
  if (server.instanceId) {
    try {
      await ec2Client.send(new TerminateInstancesCommand({
        InstanceIds: [server.instanceId]
      }));
    } catch (e) {
      console.error(`[Watchdog] Failed to terminate EC2 instance ${server.instanceId}`, e);
    }
  }
  
  server.status = 'error';
  server.statusMessage = reason;
  server.instanceId = undefined; // Mark as destroyed
  await server.save();
}

// Start the watchdog interval (runs every 2 minutes)
export function startWatchdog() {
  setInterval(runWatchdog, 2 * 60 * 1000);
  console.log('🐕 Watchdog service started');
}
