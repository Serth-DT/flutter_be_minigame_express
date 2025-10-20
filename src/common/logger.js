import pino from 'pino';

export function createLogger(config = {}) {
  const isProduction = config.nodeEnv === 'production';
  const logLevel = process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug');

  const pinoConfig = {
    level: logLevel,
    base: undefined, // Remove pid, hostname from logs
    timestamp: pino.stdTimeFunctions.isoTime,
  };

  // Development: Pretty print with colors
  if (!isProduction) {
    pinoConfig.transport = {
      target: 'pino-pretty',
      options: {
        colorize: true,
        ignore: 'pid,hostname',
        translateTime: 'HH:MM:ss',
        singleLine: false,
      }
    };
  } else {
    // Production: JSON format for log aggregation
    pinoConfig.formatters = {
      level: (label) => ({ level: label }),
    };
    // Redact sensitive fields
    pinoConfig.redact = {
      paths: ['req.headers.authorization', 'password', 'token', 'accessToken', 'refreshToken'],
      censor: '[REDACTED]'
    };
  }

  return pino(pinoConfig);
}

