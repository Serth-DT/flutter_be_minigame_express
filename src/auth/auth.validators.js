import { plainToInstance } from 'class-transformer';
import { validateSync, IsEmail, IsString, MinLength, MaxLength, Matches } from 'class-validator';
import { createError } from '../common/errors/http-error.js';

function __decorate(decorators, target, key, desc) {
  let c = arguments.length;
  let r = c < 3 ? target : desc === null ? Object.getOwnPropertyDescriptor(target, key) : desc;
  let d;
  for (let i = decorators.length - 1; i >= 0; i -= 1) {
    if ((d = decorators[i])) {
      r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    }
  }
  if (c > 3 && r) {
    Object.defineProperty(target, key, r);
  }
  return r;
}

class RegisterDto {
  constructor() {
    this.email = undefined;
    this.password = undefined;
    this.displayName = undefined;
  }
}

class LoginDto {
  constructor() {
    this.email = undefined;
    this.password = undefined;
  }
}

class RefreshDto {
  constructor() {
    this.refreshToken = undefined;
  }
}

class LogoutDto {
  constructor() {
    this.refreshToken = undefined;
  }
}

__decorate([
  IsEmail({}, { message: 'Email must be valid' })
], RegisterDto.prototype, 'email', void 0);

__decorate([
  IsString(),
  Matches(/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/)
], RegisterDto.prototype, 'password', void 0);

__decorate([
  IsString(),
  MinLength(3),
  MaxLength(50)
], RegisterDto.prototype, 'displayName', void 0);

__decorate([
  IsEmail()
], LoginDto.prototype, 'email', void 0);

__decorate([
  IsString(),
  MinLength(8)
], LoginDto.prototype, 'password', void 0);

__decorate([
  IsString()
], RefreshDto.prototype, 'refreshToken', void 0);

__decorate([
  IsString()
], LogoutDto.prototype, 'refreshToken', void 0);

function parseErrors(errors) {
  return errors.map((error) => ({
    property: error.property,
    constraints: error.constraints
  }));
}

export function validateRegisterDto(payload) {
  return validateDto(RegisterDto, payload);
}

export function validateLoginDto(payload) {
  return validateDto(LoginDto, payload);
}

export function validateRefreshDto(payload) {
  return validateDto(RefreshDto, payload);
}

export function validateLogoutDto(payload) {
  return validateDto(LogoutDto, payload);
}

function validateDto(dtoClass, payload) {
  const instance = plainToInstance(dtoClass, payload, {
    enableImplicitConversion: false
  });

  const errors = validateSync(instance, {
    whitelist: true,
    forbidNonWhitelisted: true
  });

  if (errors.length > 0) {
    throw createError.badRequest('Validation failed', parseErrors(errors));
  }

  return instance;
}

