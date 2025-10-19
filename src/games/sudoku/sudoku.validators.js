import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from "class-validator";
import { validate } from "../../common/utils/validation.js";
import { createError } from "../../common/errors/http-error.js";

const DifficultyEnum = ["EASY", "MEDIUM", "HARD"];

class SudokuStartDto {
  constructor() {
    this.difficulty = "EASY";
  }
}

class SudokuSubmitDto {
  constructor() {
    this.puzzleId = undefined;
    this.solution = undefined;
    this.durationMs = undefined;
    this.mistakes = undefined;
    this.attempts = undefined;
  }
}

IsString()(SudokuStartDto.prototype, "difficulty");
IsIn(DifficultyEnum)(SudokuStartDto.prototype, "difficulty");

IsString()(SudokuSubmitDto.prototype, "puzzleId");
IsArray()(SudokuSubmitDto.prototype, "solution");
ArrayMinSize(81)(SudokuSubmitDto.prototype, "solution");
ArrayMaxSize(81)(SudokuSubmitDto.prototype, "solution");
IsInt()(SudokuSubmitDto.prototype, "durationMs");
Min(0)(SudokuSubmitDto.prototype, "durationMs");
IsInt()(SudokuSubmitDto.prototype, "mistakes");
Min(0)(SudokuSubmitDto.prototype, "mistakes");
Max(81)(SudokuSubmitDto.prototype, "mistakes");
IsOptional()(SudokuSubmitDto.prototype, "attempts");
IsInt()(SudokuSubmitDto.prototype, "attempts");
Min(1)(SudokuSubmitDto.prototype, "attempts");
Max(999)(SudokuSubmitDto.prototype, "attempts");

export function validateSudokuStartDto(payload) {
  const dto = validate(SudokuStartDto, payload);
  dto.difficulty = dto.difficulty.toUpperCase();
  return dto;
}

export function validateSudokuSubmitDto(payload) {
  const dto = validate(SudokuSubmitDto, payload, {
    transformOptions: {
      enableImplicitConversion: true,
    },
  });

  if (
    !dto.solution.every(
      (value) => Number.isInteger(value) && value >= 0 && value <= 9,
    )
  ) {
    throw createError.badRequest(
      "Solution values must be integers between 0 and 9",
    );
  }

  return dto;
}
