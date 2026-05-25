import Redis from 'ioredis';

// Use environment variable or default to localhost
const REDIS_URI = process.env.REDIS_URI || 'redis://localhost:6379';

const redis = new Redis(REDIS_URI);

redis.on('error', (err) => {
  console.error('[Redis] Connection Error:', err);
});

redis.on('connect', () => {
  console.log('[Redis] Connected successfully');
});

export default redis;
