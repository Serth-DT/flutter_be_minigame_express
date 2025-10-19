export class HealthService {
  constructor({ prisma, redis }) {
    this.prisma = prisma;
    this.redis = redis;
    this.startedAt = Date.now();
  }

  async check() {
    const uptime = Date.now() - this.startedAt;
    const checks = {
      database: false,
      redis: false
    };

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      checks.database = true;
    } catch (error) {
      checks.database = false;
      checks.databaseError = error.message;
    }

    try {
      const pong = await this.redis.ping();
      checks.redis = pong === 'PONG';
    } catch (error) {
      checks.redis = false;
      checks.redisError = error.message;
    }

    const healthy = checks.database && checks.redis;

    return {
      status: healthy ? 'ok' : 'degraded',
      healthy,
      uptimeMs: uptime,
      checks
    };
  }
}

