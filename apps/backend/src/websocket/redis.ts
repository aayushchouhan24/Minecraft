import Redis from 'ioredis';
import { EventEmitter } from 'events';
import type { ServerStatus } from '@sherycraft/shared-types';
import { ServerModel } from '../db/models/Server.model.js';

export const redisClient = new Redis(process.env.REDIS_URI || '');
export const redisPubSub = new Redis(process.env.REDIS_URI || '', { enableReadyCheck: false }); // For subscriptions
export const localEmitter = new EventEmitter();

const PREFIX = 'sherycraft:server';

export async function setServerStatus(serverId: string, status: ServerStatus) {
  await redisClient.set(`${PREFIX}:${serverId}:status`, status);
  await redisClient.publish(`sherycraft:live_status:${serverId}`, JSON.stringify({ status }));
  await ServerModel.updateOne({ _id: serverId }, { $set: { status } }).catch(() => {});
}

export async function publishAgentStatus(serverId: string, connected: boolean) {
  await redisClient.publish(`sherycraft:live_status:${serverId}`, JSON.stringify({ agentConnected: connected }));
}

export async function setProvisionStage(serverId: string, stage: string) {
  await redisClient.set(`${PREFIX}:${serverId}:stage`, stage);
  await redisClient.publish(`sherycraft:live_status:${serverId}`, JSON.stringify({ status: stage }));
  await ServerModel.updateOne({ _id: serverId }, { $set: { status: stage } }).catch(() => {});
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
  // Note: we don't delete logs_cache on session end so users can still read history
  await multi.exec();
}

export async function publishLog(serverId: string, logLines: string[]) {
  if (logLines.length === 0) return;
  const multi = redisClient.multi();
  const key = `${PREFIX}:${serverId}:logs_cache`;
  
  multi.rpush(key, ...logLines);
  multi.ltrim(key, -1000, -1); // Keep last 1000 lines
  multi.publish(`sherycraft:logs:${serverId}`, JSON.stringify(logLines));
  
  await multi.exec();
}

export async function getLogs(serverId: string): Promise<string[]> {
  const key = `${PREFIX}:${serverId}:logs_cache`;
  return await redisClient.lrange(key, 0, -1);
}

export async function publishProvisionLog(serverId: string, logLines: string[]) {
  await redisClient.publish(`sherycraft:provision_logs:${serverId}`, JSON.stringify(logLines));
}

export async function publishAgentCommand(serverId: string, commandData: any) {
  await redisClient.publish(`sherycraft:agent_commands:${serverId}`, JSON.stringify(commandData));
}

