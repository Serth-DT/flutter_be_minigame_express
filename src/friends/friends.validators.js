import { IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { validate } from '../common/utils/validation.js';

class FriendRequestDto {
  constructor() {
    this.userId = undefined;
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

IsString()(FriendRequestDto.prototype, 'userId');
IsString()(FriendAcceptDto.prototype, 'friendId');
IsString()(FriendIdParams.prototype, 'friendId');
IsString()(FriendSearchQueryDto.prototype, 'query');
MinLength(1)(FriendSearchQueryDto.prototype, 'query');
MaxLength(120)(FriendSearchQueryDto.prototype, 'query');
IsOptional()(FriendSearchQueryDto.prototype, 'limit');
IsInt()(FriendSearchQueryDto.prototype, 'limit');
Min(1)(FriendSearchQueryDto.prototype, 'limit');

export function validateFriendRequestDto(payload) {
  return validate(FriendRequestDto, payload);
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
