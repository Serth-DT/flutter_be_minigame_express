import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { validate } from '../common/utils/validation.js';

const GameEnum = ['SUDOKU', 'CARO', 'PUZZLE', 'RUBIK'];
const PeriodEnum = ['week', 'month', 'all'];

class LeaderboardQueryDto {
  constructor() {
    this.game = undefined;
    this.period = 'week';
    this.limit = 10;
  }
}

IsString()(LeaderboardQueryDto.prototype, 'game');
IsIn(GameEnum)(LeaderboardQueryDto.prototype, 'game');
IsOptional()(LeaderboardQueryDto.prototype, 'period');
IsString()(LeaderboardQueryDto.prototype, 'period');
IsIn(PeriodEnum)(LeaderboardQueryDto.prototype, 'period');
IsOptional()(LeaderboardQueryDto.prototype, 'limit');
IsInt()(LeaderboardQueryDto.prototype, 'limit');
Min(1)(LeaderboardQueryDto.prototype, 'limit');
Max(100)(LeaderboardQueryDto.prototype, 'limit');

export function validateLeaderboardQuery(query) {
  return validate(LeaderboardQueryDto, query, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
}
