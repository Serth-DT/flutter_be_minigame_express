import { AppError } from './app-error.js';

export const createError = {
  badRequest: (message, details) => new AppError(message || 'Bad Request', 400, { details }),
  unauthorized: (message) => new AppError(message || 'Unauthorized', 401),
  forbidden: (message) => new AppError(message || 'Forbidden', 403),
  notFound: (message) => new AppError(message || 'Not Found', 404),
  conflict: (message) => new AppError(message || 'Conflict', 409),
  tooManyRequests: (message) => new AppError(message || 'Too Many Requests', 429),
  internal: (message, details) => new AppError(message || 'Internal Server Error', 500, { details, isOperational: false })
};

