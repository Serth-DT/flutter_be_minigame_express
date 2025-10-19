import { ArrayMinSize, IsArray, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { createError } from '../../common/errors/http-error.js';
import { validate } from '../../common/utils/validation.js';

class RubikSolveDto {
  constructor() {
    this.facelets = undefined;
    this.format = 'facelets';
    this.images = undefined;
  }
}

IsOptional()(RubikSolveDto.prototype, 'facelets');
IsString()(RubikSolveDto.prototype, 'facelets');
Length(54, 54)(RubikSolveDto.prototype, 'facelets');
IsString()(RubikSolveDto.prototype, 'format');
IsIn(['facelets'])(RubikSolveDto.prototype, 'format');
IsOptional()(RubikSolveDto.prototype, 'images');
IsArray()(RubikSolveDto.prototype, 'images');
ArrayMinSize(6)(RubikSolveDto.prototype, 'images');
IsString({ each: true })(RubikSolveDto.prototype, 'images');

export function validateRubikSolveDto(payload) {
  const dto = validate(RubikSolveDto, payload);
  if (!dto.facelets && (!dto.images || dto.images.length === 0)) {
    throw createError.badRequest('Either facelets or images must be provided');
  }
  if (dto.facelets) {
    dto.facelets = dto.facelets.toUpperCase();
  }
  return dto;
}
