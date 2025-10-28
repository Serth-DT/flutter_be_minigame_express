import dotenv from 'dotenv';

const envFile = process.env.ENV_FILE || '.env';
dotenv.config({ path: envFile });

const parseIntEnv = (value, fallback) => {
  if (!value) return fallback;
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const parseMsEnv = (value, fallback) => {
  if (!value) return fallback;
  const parsed = parseInt(value, 10);
  if (!Number.isNaN(parsed)) return parsed;
  // support "15m" style durations
  const match = /^(\d+)(ms|s|m|h|d)$/i.exec(value);
  if (!match) return fallback;
  const amount = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };
  return amount * (multipliers[unit] || 1);
};

export function createConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const accessTtlRaw = process.env.JWT_ACCESS_TTL || '15m';
  const refreshTtlRaw = process.env.JWT_REFRESH_TTL || '7d';

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: parseIntEnv(process.env.PORT, 3000),
    databaseUrl: process.env.DATABASE_URL,
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    corsOrigins: (process.env.CORS_ORIGINS || '').split(',').filter(Boolean),
    rateLimit: {
      windowMs: parseMsEnv(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
      max: parseIntEnv(process.env.RATE_LIMIT_MAX, 120)
    },
    jwt: {
      accessSecret: process.env.JWT_SECRET,
      refreshSecret: process.env.JWT_REFRESH_SECRET,
      accessTtl: accessTtlRaw,
      accessTtlMs: parseMsEnv(accessTtlRaw, 15 * 60 * 1000),
      refreshTtl: refreshTtlRaw,
      refreshTtlMs: parseMsEnv(refreshTtlRaw, 7 * 24 * 60 * 60 * 1000)
    },
    rubik: {
      solverTimeoutMs: parseIntEnv(process.env.RUBIK_SOLVER_TIMEOUT_MS, 60_000),
      cacheTtlSeconds: parseIntEnv(process.env.RUBIK_CACHE_TTL_S, 300),
      solverWorkers: parseIntEnv(process.env.RUBIK_SOLVER_WORKERS, 2),
      visionServiceUrl: process.env.RUBIK_VISION_URL || ''
    },
    metrics: {
      prefix: process.env.METRICS_PREFIX || 'minigame_'
    },
    invites: {
      defaultTtlMinutes: parseIntEnv(process.env.INVITE_DEFAULT_TTL_MINUTES, 60)
    },
    matches: {
      maxConcurrent: parseIntEnv(process.env.MAX_CONCURRENT_MATCHES, 4),
      lobbyTtlMinutes: parseIntEnv(process.env.MATCH_LOBBY_TTL_MINUTES, 30),
      caroStateTtlSeconds: parseIntEnv(process.env.CARO_STATE_TTL_SECONDS, 6 * 60 * 60)
    },
    websocket: {
      namespace: '/ws'
    }
  };
}
