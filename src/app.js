import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { scopePerRequest } from 'awilix-express';
import swaggerUi from 'swagger-ui-express';
import { requestContext } from './common/middleware/request-context.js';
import { metricsMiddleware } from './metrics/metrics.middleware.js';
import { notFound } from './common/middleware/not-found.js';
import { errorHandler } from './common/middleware/error-handler.js';
import { buildSwaggerSpec } from './config/swagger.js';
import { createRouter } from './router.js';

export function createApp(container) {
  const app = express();
  const config = container.resolve('config');
  const logger = container.resolve('logger');
  const metrics = container.resolve('metrics');

  app.set('env', config.nodeEnv);

  const swaggerSpec = buildSwaggerSpec(config);

  const corsOrigins = config.corsOrigins;
  const corsOptions = {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (corsOrigins.length === 0 || corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true
  };

  const limiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    standardHeaders: true,
    legacyHeaders: false
  });

  app.use(scopePerRequest(container));
  app.use((req, _res, next) => {
    if (!req.scope) {
      req.scope = req.container;
    }
    next();
  });
  app.use(requestContext());
  app.use(pinoHttp({
    logger,
    autoLogging: {
      ignorePaths: ['/healthz', '/metrics']
    },
    customProps: (req) => ({
      requestId: req.context?.requestId,
      userId: req.context?.userId || null,
      matchId: req.context?.matchId || null
    })
  }));
  app.use(metricsMiddleware(metrics));
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(compression());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(limiter);

  app.get('/healthz', async (req, res, next) => {
    try {
      const healthService = req.scope.resolve('healthService');
      const status = await healthService.check();
      res.status(status.healthy ? 200 : 503).json(status);
    } catch (error) {
      next(error);
    }
  });

  app.use('/metrics', async (req, res, next) => {
    try {
      res.set('Content-Type', metrics.register.contentType);
      res.end(await metrics.register.metrics());
    } catch (error) {
      next(error);
    }
  });

  // Swagger UI at both /docs and /api-docs
  app.use('/docs', swaggerUi.serve);
  app.get('/docs', swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'Mini-game API Documentation',
    customCss: '.swagger-ui .topbar { display: none }',
  }));
  
  // Alias for /api-docs
  app.use('/api-docs', swaggerUi.serve);
  app.get('/api-docs', swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'Mini-game API Documentation',
    customCss: '.swagger-ui .topbar { display: none }',
  }));

  const router = createRouter(container);
  app.use(router);

  app.use(notFound());
  app.use(errorHandler());

  return app;
}
