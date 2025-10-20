import 'reflect-metadata';
import 'express-async-errors';
import { createServer } from 'http';
import { createContainer } from './container.js';
import { createApp } from './app.js';
import { setupSocketServer } from './ws/socket.js';

async function bootstrap() {
  const container = createContainer();
  const logger = container.resolve('logger');
  const config = container.resolve('config');
  const prisma = container.resolve('prisma');
  const redis = container.resolve('redis');

  const app = createApp(container);
  const server = createServer(app);

  setupSocketServer(server, container);

  server.listen(config.port, '0.0.0.0', () => {
    logger.info({ port: config.port, host: '0.0.0.0' }, 'Server listening on all interfaces');
  });

  const shutdown = async () => {
    logger.info('Shutting down gracefully...');
    server.close();
    await prisma.$disconnect();
    await redis.quit();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((error) => {
  console.error('Failed to start application', error);
  process.exit(1);
});
