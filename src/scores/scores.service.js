import { Prisma } from '@prisma/client';
import { createError } from '../common/errors/http-error.js';
import { hashToken } from '../common/utils/hash-token.js';

const DIFFICULTY_COEFFICIENT = {
  EASY: 1.0,
  MEDIUM: 1.2,
  HARD: 1.5
};

const GAME_BASE_POINTS = {
  SUDOKU: 1000,
  CARO: 0,
  PUZZLE: 600,
  RUBIK: 1200
};

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export class ScoresService {
  constructor({ prisma, redis, metrics, logger }) {
    this.prisma = prisma;
    this.redis = redis;
    this.metrics = metrics;
    this.logger = logger;
  }

  async ensureGame(gameType) {
    const game = await this.prisma.game.findUnique({ where: { type: gameType } });
    if (!game) {
      throw createError.badRequest('Unsupported game type');
    }
    return game;
  }

  async createScore(userId, payload, idempotencyKey) {
    if (!idempotencyKey) {
      throw createError.badRequest('Idempotency-Key header required');
    }

    const lockKey = `idem:scores:${hashToken(`${userId}:${idempotencyKey}`)}`;
    const existingId = await this.redis.get(lockKey);
    if (existingId) {
      const existing = await this.prisma.score.findUnique({ where: { id: existingId } });
      if (existing) {
        return existing;
      }
    }

    const lock = await this.redis.set(lockKey, '__locked__', 'PX', 30_000, 'NX');
    if (!lock) {
      throw createError.badRequest('Duplicate request in progress');
    }

    try {
      const game = await this.ensureGame(payload.gameType);
      const points = this.calculatePoints(payload);

      const score = await this.prisma.score.create({
        data: {
          userId,
          gameId: game.id,
          difficulty: payload.difficulty,
          points,
          durationMs: payload.durationMs,
          mistakes: payload.mistakes,
          meta: payload.meta || {},
          idempotencyKey
        }
      });

      await this.redis.set(lockKey, score.id, 'PX', 30_000);

      return score;
    } catch (error) {
      await this.redis.del(lockKey);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.prisma.score.findUnique({ where: { idempotencyKey } });
        if (existing) {
          return existing;
        }
      }
      this.logger.error({ err: error }, 'Failed to create score');
      throw error;
    }
  }

  calculatePoints(payload) {
    const coef = DIFFICULTY_COEFFICIENT[payload.difficulty] || 1;

    switch (payload.gameType) {
      case 'SUDOKU':
        return this.calculateSudokuPoints(payload, coef);
      case 'CARO':
        return this.calculateCaroPoints(payload, coef);
      case 'PUZZLE':
        return this.calculatePuzzlePoints(payload, coef);
      case 'RUBIK':
        return this.calculateRubikPoints(payload, coef);
      default:
        throw createError.badRequest('Unsupported game type');
    }
  }

  calculateSudokuPoints(payload, coef) {
    const base = GAME_BASE_POINTS.SUDOKU;
    const timeFactor = clamp(180_000 / (payload.durationMs + 1), 0.3, 1.5);
    const mistakePenalty = Math.max(0, 1 - (payload.mistakes || 0) * 0.1);
    return Math.round(base * timeFactor * mistakePenalty * coef);
  }

  calculateCaroPoints(payload, coef) {
    const baseMap = {
      WIN: 800,
      DRAW: 400,
      LOSE: 150
    };
    const base = baseMap[payload.meta?.result] || 150;
    const opponentMoves = payload.meta?.opponentMoves || 0;
    const myMoves = payload.meta?.myMoves || 0;
    const bonus = (opponentMoves - myMoves) * 5;
    return Math.round((base + bonus) * coef);
  }

  calculatePuzzlePoints(payload, coef) {
    const grid = payload.meta?.grid || 3;
    const base = 600 + grid * 100;
    const timeFactor = clamp(120_000 / (payload.durationMs + 1), 0.4, 1.4);
    const mistakePenalty = Math.max(0, 1 - (payload.mistakes || 0) * 0.05);
    return Math.round(base * timeFactor * mistakePenalty * coef);
  }

  calculateRubikPoints(payload, coef) {
    const base = GAME_BASE_POINTS.RUBIK;
    const timeFactor = clamp(90_000 / (payload.durationMs + 1), 0.4, 1.6);
    const hintsUsed = payload.meta?.hintsUsed || 0;
    const hintPenalty = Math.max(0.7, 1 - hintsUsed * 0.05);
    return Math.round(base * timeFactor * hintPenalty * coef);
  }

  async listForUser(userId, pagination) {
    const page = Math.max(1, pagination.page || 1);
    const pageSize = Math.min(100, Math.max(1, pagination.pageSize || 20));
    const skip = (page - 1) * pageSize;

    const [scores, total] = await Promise.all([
      this.prisma.score.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
        include: {
          game: true
        }
      }),
      this.prisma.score.count({ where: { userId } })
    ]);

    return {
      data: scores,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize)
      }
    };
  }
}
