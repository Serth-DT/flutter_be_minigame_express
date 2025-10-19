import { v4 as uuid } from 'uuid';
import { generatePuzzle } from './puzzle.engine.js';
import { createError } from '../../common/errors/http-error.js';

const PUZZLE_TTL_SECONDS = 60 * 30;

export class PuzzleService {
  constructor({ redis, scoresService }) {
    this.redis = redis;
    this.scoresService = scoresService;
  }

  async startGame(userId, payload) {
    const puzzleId = uuid();
    const tiles = generatePuzzle(payload.grid);
    const key = this.getKey(puzzleId);

    await this.redis.set(
      key,
      JSON.stringify({
        grid: payload.grid,
        difficulty: payload.difficulty,
        userId
      }),
      'EX',
      PUZZLE_TTL_SECONDS
    );

    return {
      puzzleId,
      tiles,
      imgUrl: `https://picsum.photos/seed/${puzzleId}/600`
    };
  }

  async submit(userId, payload) {
    const key = this.getKey(payload.puzzleId);
    const cached = await this.redis.get(key);
    if (!cached) {
      throw createError.badRequest('Puzzle not found');
    }

    const state = JSON.parse(cached);
    if (state.userId !== userId) {
      throw createError.forbidden('Puzzle does not belong to user');
    }

    await this.redis.del(key);

    const score = await this.scoresService.createScore(
      userId,
      {
        gameType: 'PUZZLE',
        difficulty: state.difficulty,
        durationMs: payload.durationMs,
        mistakes: payload.mistakes,
        meta: {
          grid: state.grid,
          puzzleId: payload.puzzleId
        }
      },
      `puzzle:${payload.puzzleId}`
    );

    return { points: score.points };
  }

  getKey(puzzleId) {
    return `puzzle:${puzzleId}`;
  }
}

