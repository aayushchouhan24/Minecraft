import Redis from 'ioredis';

// ============================================================
// Redis / Valkey Service (Aiven TLS)
// ============================================================

let redisClient: Redis | null = null;

export async function connectRedis(): Promise<Redis> {
  if (redisClient) {
    return redisClient;
  }

  const uri = process.env.REDIS_URI;
  if (!uri) {
    throw new Error('REDIS_URI is not set in environment variables');
  }

  redisClient = new Redis(uri, {
    tls: uri.startsWith('rediss://') ? {} : undefined,
    maxRetriesPerRequest: 3,
    retryStrategy: times => {
      if (times > 5) {
        return null; // Stop retrying after 5 attempts
      }
      return Math.min(times * 200, 2000);
    },
    lazyConnect: false,
  });

  redisClient.on('connect', () => console.log('⚡ Redis: Connected'));
  redisClient.on('ready', () => console.log('⚡ Redis: Ready'));
  redisClient.on('error', err => console.error('❌ Redis error:', err.message));
  redisClient.on('close', () => console.warn('⚠️  Redis: Connection closed'));

  await redisClient.ping();
  return redisClient;
}

export function getRedis(): Redis {
  if (!redisClient) {
    throw new Error('Redis not connected. Call connectRedis() first.');
  }
  return redisClient;
}

// ------ Key Helpers ------

export const RedisKeys = {
  session: (userId: string) => `session:${userId}`,
  serverState: (serverId: string) => `server:${serverId}:state`,
  serverMetrics: (serverId: string) => `server:${serverId}:metrics`,
  refreshToken: (sessionId: string) => `refresh:${sessionId}`,
};

// ------ Server State ------

export type ServerState = 'creating' | 'running' | 'stopped' | 'starting' | 'stopping' | 'error';

export async function setServerState(serverId: string, state: ServerState): Promise<void> {
  await getRedis().set(RedisKeys.serverState(serverId), state, 'EX', 86400);
}

export async function getServerState(serverId: string): Promise<ServerState | null> {
  return getRedis().get(RedisKeys.serverState(serverId)) as Promise<ServerState | null>;
}

// ------ Telemetry ------

export async function pushMetrics(serverId: string, metrics: object): Promise<void> {
  const key = RedisKeys.serverMetrics(serverId);
  const redis = getRedis();
  await redis.lpush(key, JSON.stringify(metrics));
  await redis.ltrim(key, 0, 99); // Keep last 100 metrics snapshots
  await redis.expire(key, 3600);
}

export async function getMetricsHistory(serverId: string, count = 60): Promise<object[]> {
  const key = RedisKeys.serverMetrics(serverId);
  const raw = await getRedis().lrange(key, 0, count - 1);
  return raw.map(r => JSON.parse(r) as object);
}
