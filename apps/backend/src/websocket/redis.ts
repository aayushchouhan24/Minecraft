import Redis from 'ioredis';
import type { ServerStatus } from '@sherycraft/shared-types';

export const redisClient = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
export const redisPubSub = new Redis(process.env.REDIS_URL || 'redis://localhost:6379'); // For subscriptions

const PREFIX = 'sherycraft:server';

export async function setServerStatus(serverId: string, status: ServerStatus) {
  await redisClient.set(`${PREFIX}:${serverId}:status`, status);
}

export async function setProvisionStage(serverId: string, stage: string) {
  await redisClient.set(`${PREFIX}:${serverId}:stage`, stage);
}

export async function updateHeartbeat(serverId: string, metrics: any) {
  const multi = redisClient.multi();
  
  // Update heartbeat with 30s TTL
  multi.set(`${PREFIX}:${serverId}:heartbeat`, Date.now().toString(), 'EX', 30);
  
  // Update metrics with 30s TTL
  multi.set(`${PREFIX}:${serverId}:metrics`, JSON.stringify(metrics), 'EX', 30);
  
  await multi.exec();
}

export async function removeSession(serverId: string) {
  const multi = redisClient.multi();
  multi.del(`${PREFIX}:${serverId}:status`);
  multi.del(`${PREFIX}:${serverId}:stage`);
  multi.del(`${PREFIX}:${serverId}:heartbeat`);
  multi.del(`${PREFIX}:${serverId}:metrics`);
  await multi.exec();
}

export async function publishLog(serverId: string, logLines: string[]) {
  // Use pubsub for MVP
  await redisClient.publish(`sherycraft:logs:${serverId}`, JSON.stringify(logLines));
}

export async function publishProvisionLog(serverId: string, logLines: string[]) {
  await redisClient.publish(`sherycraft:provision_logs:${serverId}`, JSON.stringify(logLines));
}
