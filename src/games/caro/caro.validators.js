import { IsArray, IsIn, IsString } from 'class-validator';
import { validate } from '../../common/utils/validation.js';
import { createError } from '../../common/errors/http-error.js';

const DifficultyEnum = ['EASY', 'MEDIUM', 'HARD'];

class CaroMoveDto {
  constructor() {
    this.gameId = undefined;
    this.moves = undefined;
    this.difficulty = 'EASY';
  }
}

IsString()(CaroMoveDto.prototype, 'gameId');
IsArray()(CaroMoveDto.prototype, 'moves');
IsString()(CaroMoveDto.prototype, 'difficulty');
IsIn(DifficultyEnum)(CaroMoveDto.prototype, 'difficulty');

export function validateCaroMoveDto(payload) {
  const dto = validate(CaroMoveDto, payload, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });

  if (!Array.isArray(dto.moves)) {
    throw createError.badRequest('Moves must be an array');
  }

  dto.moves = dto.moves.map((move) => ({
    x: Number(move.x),
    y: Number(move.y),
    p: move.p
  }));

  dto.difficulty = dto.difficulty.toUpperCase();

  return dto;
}
