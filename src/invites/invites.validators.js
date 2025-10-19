import { IsIn, IsInt, IsObject, IsOptional, IsString, Min } from 'class-validator';
import { InviteStatus } from '@prisma/client';
import { validate } from '../common/utils/validation.js';
import { createError } from '../common/errors/http-error.js';

const GameTypeEnum = ['SUDOKU', 'CARO', 'PUZZLE', 'RUBIK'];

class CreateInviteDto {
  constructor() {
    this.toUserId = undefined;
    this.gameType = undefined;
    this.payload = {};
    this.ttlMinutes = undefined;
  }
}

class InviteActionParams {
  constructor() {
    this.code = undefined;
  }
}

IsOptional()(CreateInviteDto.prototype, 'toUserId');
IsString()(CreateInviteDto.prototype, 'toUserId');
IsString()(CreateInviteDto.prototype, 'gameType');
IsIn(GameTypeEnum)(CreateInviteDto.prototype, 'gameType');
IsOptional()(CreateInviteDto.prototype, 'payload');
IsObject()(CreateInviteDto.prototype, 'payload');
IsOptional()(CreateInviteDto.prototype, 'ttlMinutes');
IsInt()(CreateInviteDto.prototype, 'ttlMinutes');
Min(1)(CreateInviteDto.prototype, 'ttlMinutes');

IsString()(InviteActionParams.prototype, 'code');

export function validateCreateInviteDto(payload) {
  const dto = validate(CreateInviteDto, payload, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
  dto.gameType = dto.gameType.toUpperCase();
  return dto;
}

export function validateInviteCodeParams(params) {
  return validate(InviteActionParams, params);
}

export function validateInviteQuery(query) {
  const status = query.status ? String(query.status).toUpperCase() : undefined;
  if (status && !Object.keys(InviteStatus).includes(status)) {
    throw createError.badRequest('Invalid status filter');
  }
  return { status };
}
