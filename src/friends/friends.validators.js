import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength
} from 'class-validator';
import { validate } from '../common/utils/validation.js';
import { createError } from '../common/errors/http-error.js';

class FriendRequestDto {
  constructor() {
    this.userId = undefined;
    this.email = undefined;
  }
}

class FriendAcceptDto {
  constructor() {
    this.friendId = undefined;
  }
}

class FriendIdParams {
  constructor() {
    this.friendId = undefined;
  }
}

class FriendSearchQueryDto {
  constructor() {
    this.query = undefined;
    this.limit = 10;
  }
}

IsOptional()(FriendRequestDto.prototype, 'userId');
IsString()(FriendRequestDto.prototype, 'userId');
IsOptional()(FriendRequestDto.prototype, 'email');
IsString()(FriendRequestDto.prototype, 'email');
MinLength(1)(FriendRequestDto.prototype, 'email');
MaxLength(120)(FriendRequestDto.prototype, 'email');

IsString()(FriendAcceptDto.prototype, 'friendId');
IsString()(FriendIdParams.prototype, 'friendId');
IsString()(FriendSearchQueryDto.prototype, 'query');
MinLength(1)(FriendSearchQueryDto.prototype, 'query');
MaxLength(120)(FriendSearchQueryDto.prototype, 'query');
IsOptional()(FriendSearchQueryDto.prototype, 'limit');
IsInt()(FriendSearchQueryDto.prototype, 'limit');
Min(1)(FriendSearchQueryDto.prototype, 'limit');

export function validateFriendRequestDto(payload) {
  const dto = validate(FriendRequestDto, payload);
  if ((!dto.userId || !dto.userId.trim()) && (!dto.email || !dto.email.trim())) {
    throw createError.badRequest('Either userId or email must be provided');
  }
  if (dto.email) {
    dto.email = dto.email.trim();
  }
  if (dto.userId) {
    dto.userId = dto.userId.trim();
  }
  return dto;
}

export function validateFriendAcceptDto(payload) {
  return validate(FriendAcceptDto, payload);
}

export function validateFriendIdParams(params) {
  return validate(FriendIdParams, params);
}

export function validateFriendSearchQuery(query) {
  return validate(FriendSearchQueryDto, query, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
}
