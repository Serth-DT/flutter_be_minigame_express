import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from "class-validator";
import { validate } from "../common/utils/validation.js";

const GameTypeEnum = ["SUDOKU", "CARO", "PUZZLE", "RUBIK"];
const DifficultyEnum = ["EASY", "MEDIUM", "HARD"];
const OutcomeEnum = ["WIN", "LOSS", "DRAW", "COMPLETED", "ABANDONED"];

class RecordStatDto {
  constructor() {
    this.gameType = undefined;
    this.difficulty = undefined;
    this.outcome = undefined;
    this.durationMs = undefined;
    this.moves = undefined;
    this.mistakes = undefined;
    this.points = undefined;
    this.meta = undefined;
  }
}

IsString()(RecordStatDto.prototype, "gameType");
IsIn(GameTypeEnum)(RecordStatDto.prototype, "gameType");

IsOptional()(RecordStatDto.prototype, "difficulty");
IsString()(RecordStatDto.prototype, "difficulty");
IsIn(DifficultyEnum)(RecordStatDto.prototype, "difficulty");

IsString()(RecordStatDto.prototype, "outcome");
IsIn(OutcomeEnum)(RecordStatDto.prototype, "outcome");

IsOptional()(RecordStatDto.prototype, "durationMs");
IsInt()(RecordStatDto.prototype, "durationMs");
Min(0)(RecordStatDto.prototype, "durationMs");

IsOptional()(RecordStatDto.prototype, "moves");
IsInt()(RecordStatDto.prototype, "moves");
Min(0)(RecordStatDto.prototype, "moves");
Max(1000)(RecordStatDto.prototype, "moves");

IsOptional()(RecordStatDto.prototype, "mistakes");
IsInt()(RecordStatDto.prototype, "mistakes");
Min(0)(RecordStatDto.prototype, "mistakes");
Max(999)(RecordStatDto.prototype, "mistakes");

IsOptional()(RecordStatDto.prototype, "points");
IsInt()(RecordStatDto.prototype, "points");
Min(0)(RecordStatDto.prototype, "points");

IsOptional()(RecordStatDto.prototype, "meta");
IsObject()(RecordStatDto.prototype, "meta");

export function validateRecordStatDto(payload) {
  return validate(RecordStatDto, payload);
}
