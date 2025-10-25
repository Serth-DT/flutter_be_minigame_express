import { ArrayMinSize, IsArray, IsIn, IsObject, IsOptional, IsString, Length } from 'class-validator';
import { createError } from '../../common/errors/http-error.js';
import { validate } from '../../common/utils/validation.js';

const RUBIK_PALETTE_KEYS = ['U', 'R', 'F', 'D', 'L', 'B'];

class RubikSolveDto {
  constructor() {
    this.facelets = undefined;
    this.format = 'facelets';
    this.images = undefined;
    this.palette = undefined;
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
IsOptional()(RubikSolveDto.prototype, 'palette');
IsObject()(RubikSolveDto.prototype, 'palette');

export function validateRubikSolveDto(payload) {
  const dto = validate(RubikSolveDto, payload);
  if (!dto.facelets && (!dto.images || dto.images.length === 0)) {
    throw createError.badRequest('Either facelets or images must be provided');
  }
  if (dto.facelets) {
    dto.facelets = dto.facelets.toUpperCase();
  }
  if (payload?.palette !== undefined) {
    const { palette } = validateRubikPaletteDto({ palette: payload.palette });
    dto.palette = palette;
  }
  return dto;
}

class RubikCalibrateDto {
  constructor() {
    this.images = undefined;
  }
}

IsArray()(RubikCalibrateDto.prototype, 'images');
ArrayMinSize(6)(RubikCalibrateDto.prototype, 'images');
IsString({ each: true })(RubikCalibrateDto.prototype, 'images');

export function validateRubikCalibrateDto(payload) {
  return validate(RubikCalibrateDto, payload);
}

export function validateRubikPaletteDto(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw createError.badRequest('Payload must be an object');
  }

  const { palette } = payload;
  if (!palette || typeof palette !== 'object' || Array.isArray(palette)) {
    throw createError.badRequest('Palette must be an object');
  }

  const normalized = {};

  for (const key of RUBIK_PALETTE_KEYS) {
    const value = palette[key];
    if (!Array.isArray(value) || value.length < 3) {
      throw createError.badRequest(`Palette for ${key} must contain 3 numeric channels`);
    }

    normalized[key] = value.slice(0, 3).map((channel, idx) => {
      const numeric = Number(channel);
      if (!Number.isFinite(numeric)) {
        throw createError.badRequest(`Palette value ${channel} for ${key}[${idx}] must be a number`);
      }
      if (numeric < 0 || numeric > 255) {
        throw createError.badRequest(`Palette values must be between 0 and 255`);
      }
      return Math.round(numeric);
    });
  }

  return { palette: normalized };
}
