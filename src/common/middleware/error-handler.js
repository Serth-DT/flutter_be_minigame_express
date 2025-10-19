import { randomUUID } from 'crypto';
import { AppError } from '../errors/app-error.js';

export function errorHandler() {
  return (err, req, res, _next) => {
    let appError = err;

    if (!(err instanceof AppError)) {
      appError = new AppError(err.message || 'Internal Server Error', err.status || 500, {
        isOperational: false
      });
    }

    const errorId = appError.errorId || randomUUID();
    const statusCode = appError.statusCode || 500;
    const responsePayload = {
      errorId,
      message: statusCode >= 500 && req.app.get('env') === 'production'
        ? 'Internal Server Error'
        : appError.message
    };

    if (appError.details && statusCode < 500) {
      responsePayload.details = appError.details;
    }

    if (req.log) {
      req.log.error({ err, errorId, statusCode }, 'Request failed');
    } else if (req.scope?.resolve) {
      const logger = req.scope.resolve('logger');
      logger.error({ err, errorId, statusCode }, 'Request failed');
    }

    res.status(statusCode).json(responsePayload);
  };
}
