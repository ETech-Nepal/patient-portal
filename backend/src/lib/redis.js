import Redis from 'ioredis';
import { config } from '../config.js';
import { logger } from './logger.js';

// Single shared connection (ioredis lazy-connects and auto-reconnects).
export const redis = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: 3,
  lazyConnect: false,
});

redis.on('error', (err) => logger.error({ err: err.message }, 'redis error'));
redis.on('connect', () => logger.info('redis connected'));
