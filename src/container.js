import { createContainer as awilixCreateContainer, asValue } from 'awilix';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { createConfig } from './config/env.js';
import { createLogger } from './common/logger.js';
import { createMetrics } from './metrics/metrics.service.js';
import { registerModules } from './modules.js';

export function createContainer() {
  const container = awilixCreateContainer({
    injectionMode: 'PROXY'
  });

  const config = createConfig();
  const logger = createLogger(config);
  const prisma = new PrismaClient();
  const redis = new Redis(config.redisUrl);
  const metrics = createMetrics(config);

  container.register({
    config: asValue(config),
    logger: asValue(logger),
    prisma: asValue(prisma),
    redis: asValue(redis),
    metrics: asValue(metrics)
  });

  registerModules(container);

  return container;
}

