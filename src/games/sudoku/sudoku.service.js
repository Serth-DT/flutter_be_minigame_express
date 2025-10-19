import { v4 as uuid } from "uuid";
import { generateSudokuPuzzle, verifySudokuSolution } from "./sudoku.engine.js";
import { createError } from "../../common/errors/http-error.js";

const PUZZLE_TTL_SECONDS = 60 * 30; // 30 minutes

export class SudokuService {
  constructor({ redis, scoresService, config, logger }) {
    this.redis = redis;
    this.scoresService = scoresService;
    this.config = config;
    this.logger = logger;
  }

  async startGame(userId, payload) {
    const { puzzle, solution } = generateSudokuPuzzle(payload.difficulty);
    const puzzleId = uuid();
    const key = this.getRedisKey(puzzleId);

    await this.redis.set(
      key,
      JSON.stringify({
        puzzle,
        solution,
        difficulty: payload.difficulty,
        userId,
      }),
      "EX",
      PUZZLE_TTL_SECONDS,
    );

    const response = {
      puzzleId,
      board: puzzle,
    };

    if (!this.config.isProduction) {
      response.solution = solution;
      this.logger.info(
        { puzzleId, difficulty: payload.difficulty, solution },
        "Sudoku puzzle generated",
      );
    }

    return response;
  }

  async submitSolution(userId, payload) {
    const key = this.getRedisKey(payload.puzzleId);
    const cached = await this.redis.get(key);
    if (!cached) {
      throw createError.badRequest("Puzzle has expired or was not found");
    }

    const state = JSON.parse(cached);
    if (state.userId !== userId) {
      throw createError.forbidden("Puzzle does not belong to user");
    }

    const valid = verifySudokuSolution(state.puzzle, payload.solution);
    if (!valid) {
      if (!this.config.isProduction) {
        this.logger.warn(
          {
            puzzleId: payload.puzzleId,
            submitted: payload.solution,
            expected: state.solution,
          },
          "Sudoku submission invalid",
        );
      }
      return {
        valid: false,
        points: 0,
        ...(this.config.isProduction ? {} : { solution: state.solution }),
      };
    }

    await this.redis.del(key);

    const scorePayload = {
      gameType: "SUDOKU",
      difficulty: state.difficulty,
      durationMs: payload.durationMs,
      mistakes: payload.mistakes,
      meta: {
        puzzleId: payload.puzzleId,
        attempts: payload.attempts ?? 1,
      },
    };

    const score = await this.scoresService.createScore(
      userId,
      scorePayload,
      `sudoku:${payload.puzzleId}`,
    );

    return {
      valid: true,
      points: score.points,
      ...(this.config.isProduction ? {} : { solution: state.solution }),
    };
  }

  getRedisKey(puzzleId) {
    return `sudoku:puzzle:${puzzleId}`;
  }
}
