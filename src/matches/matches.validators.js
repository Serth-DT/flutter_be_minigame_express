import { IsBoolean, IsString } from 'class-validator';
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

IsString()(MatchIdParams.prototype, 'id');
IsBoolean()(ReadyDto.prototype, 'ready');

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

