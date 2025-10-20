import { IsBoolean, IsInt, IsString } from 'class-validator';
import { validate } from '../common/utils/validation.js';

class MatchIdParams {
  constructor() {
    this.id = undefined;
  }
}

class ReadyDto {
  constructor() {
    this.ready = undefined;
  }
}

class MoveDto {
  constructor() {
    this.x = undefined;
    this.y = undefined;
  }
}

IsString()(MatchIdParams.prototype, 'id');
IsBoolean()(ReadyDto.prototype, 'ready');
IsInt()(MoveDto.prototype, 'x');
IsInt()(MoveDto.prototype, 'y');

export function validateMatchParams(params) {
  return validate(MatchIdParams, params);
}

export function validateReadyDto(payload) {
  return validate(ReadyDto, payload, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
}

export function validateMoveDto(payload) {
  return validate(MoveDto, payload, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
}

