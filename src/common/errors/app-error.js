export class AppError extends Error {
  constructor(message, statusCode = 500, options = {}) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.details = options.details || null;
    this.errorId = options.errorId || null;
    this.isOperational = options.isOperational !== undefined ? options.isOperational : true;
  }
}

