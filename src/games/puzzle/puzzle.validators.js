import { IsIn, IsInt, IsString, Max, Min } from 'class-validator';
import { validate } from '../../common/utils/validation.js';
import { createError } from '../../common/errors/http-error.js';

const DifficultyEnum = ['EASY', 'MEDIUM', 'HARD'];
const GridEnum = [3, 4, 5];

class PuzzleStartDto {
  constructor() {
    this.difficulty = 'EASY';
    this.grid = 3;
  }
}

class PuzzleSubmitDto {
  constructor() {
    this.puzzleId = undefined;
    this.durationMs = undefined;
    this.mistakes = undefined;
  }
}

IsString()(PuzzleStartDto.prototype, 'difficulty');
IsIn(DifficultyEnum)(PuzzleStartDto.prototype, 'difficulty');
IsInt()(PuzzleStartDto.prototype, 'grid');
IsIn(GridEnum)(PuzzleStartDto.prototype, 'grid');

IsString()(PuzzleSubmitDto.prototype, 'puzzleId');
IsInt()(PuzzleSubmitDto.prototype, 'durationMs');
Min(0)(PuzzleSubmitDto.prototype, 'durationMs');
IsInt()(PuzzleSubmitDto.prototype, 'mistakes');
Min(0)(PuzzleSubmitDto.prototype, 'mistakes');
Max(100)(PuzzleSubmitDto.prototype, 'mistakes');

export function validatePuzzleStartDto(payload) {
  const dto = validate(PuzzleStartDto, payload, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
  dto.difficulty = dto.difficulty.toUpperCase();
  if (!GridEnum.includes(dto.grid)) {
    throw createError.badRequest('Invalid grid value');
  }
  return dto;
}

export function validatePuzzleSubmitDto(payload) {
  return validate(PuzzleSubmitDto, payload, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
}
