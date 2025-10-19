import { IsIn, IsInt, IsOptional, IsString, IsObject, Max, Min } from 'class-validator';
import { validate } from '../common/utils/validation.js';

const GameTypeEnum = ['SUDOKU', 'CARO', 'PUZZLE', 'RUBIK'];
const DifficultyEnum = ['EASY', 'MEDIUM', 'HARD'];

class CreateScoreDto {
  constructor() {
    this.gameType = undefined;
    this.difficulty = undefined;
    this.durationMs = undefined;
    this.mistakes = undefined;
    this.meta = undefined;
  }
}

class ScoresQueryDto {
  constructor() {
    this.page = undefined;
    this.pageSize = undefined;
  }
}

IsString()(CreateScoreDto.prototype, 'gameType');
IsIn(GameTypeEnum)(CreateScoreDto.prototype, 'gameType');
IsString()(CreateScoreDto.prototype, 'difficulty');
IsIn(DifficultyEnum)(CreateScoreDto.prototype, 'difficulty');
IsInt()(CreateScoreDto.prototype, 'durationMs');
Min(0)(CreateScoreDto.prototype, 'durationMs');
IsInt()(CreateScoreDto.prototype, 'mistakes');
Min(0)(CreateScoreDto.prototype, 'mistakes');
Max(999)(CreateScoreDto.prototype, 'mistakes');
IsOptional()(CreateScoreDto.prototype, 'meta');
IsObject()(CreateScoreDto.prototype, 'meta');

IsOptional()(ScoresQueryDto.prototype, 'page');
IsInt()(ScoresQueryDto.prototype, 'page');
Min(1)(ScoresQueryDto.prototype, 'page');
IsOptional()(ScoresQueryDto.prototype, 'pageSize');
IsInt()(ScoresQueryDto.prototype, 'pageSize');
Min(1)(ScoresQueryDto.prototype, 'pageSize');
Max(100)(ScoresQueryDto.prototype, 'pageSize');

export function validateCreateScoreDto(payload) {
  return validate(CreateScoreDto, payload);
}

export function validateScoresQuery(query) {
  return validate(ScoresQueryDto, query, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
}
