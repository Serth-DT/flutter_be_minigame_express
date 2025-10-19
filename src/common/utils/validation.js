import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { createError } from '../errors/http-error.js';

export function validate(dtoClass, payload, options = {}) {
  const instance = plainToInstance(dtoClass, payload, options.transformOptions || {
    enableImplicitConversion: false
  });

  const errors = validateSync(instance, {
    whitelist: true,
    forbidNonWhitelisted: true,
    validationError: {
      target: false
    },
    ...options.validationOptions
  });

  if (errors.length > 0) {
    throw createError.badRequest('Validation failed', errors.map((error) => ({
      property: error.property,
      constraints: error.constraints
    })));
  }

  return instance;
}

