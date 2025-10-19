import { createError } from "../common/errors/http-error.js";

const OUTCOME_WIN = "WIN";
const OUTCOME_LOSS = "LOSS";
const OUTCOME_DRAW = "DRAW";

export class StatsService {
  constructor({ prisma, scoresService, logger }) {
    this.prisma = prisma;
    this.scoresService = scoresService;
    this.logger = logger;
  }

  async recordEvent(userId, payload) {
    if (!userId) {
      throw createError.badRequest("User context missing");
    }

    const normalizedOutcome = (payload.outcome || "").toUpperCase();
    const difficulty = payload.difficulty?.toUpperCase();
    const durationMs = Number.isFinite(payload.durationMs)
      ? payload.durationMs
      : 0;
    const moves = Number.isFinite(payload.moves) ? payload.moves : 0;
    const mistakes = Number.isFinite(payload.mistakes) ? payload.mistakes : 0;
    const now = new Date();

    const baseMeta =
      payload.meta && typeof payload.meta === "object" ? payload.meta : {};
    const points =
      Number.isFinite(payload.points) && payload.points >= 0
        ? payload.points
        : this.safelyCalculatePoints(payload);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.gameStat.findUnique({
        where: {
          userId_gameType: {
            userId,
            gameType: payload.gameType,
          },
        },
      });

      const updatedMeta = this.mergeMeta(existing?.meta, {
        difficulty,
        moves,
        mistakes,
        outcome: normalizedOutcome,
        meta: baseMeta,
      });

      const winIncrement = normalizedOutcome === OUTCOME_WIN ? 1 : 0;
      const lossIncrement = normalizedOutcome === OUTCOME_LOSS ? 1 : 0;
      const drawIncrement = normalizedOutcome === OUTCOME_DRAW ? 1 : 0;

      if (!existing) {
        const created = await tx.gameStat.create({
          data: {
            userId,
            gameType: payload.gameType,
            totalGames: 1,
            totalWins: winIncrement,
            totalLosses: lossIncrement,
            totalDraws: drawIncrement,
            totalPoints: points,
            totalDurationMs: durationMs,
            bestScore: points > 0 ? points : null,
            bestDurationMs: durationMs > 0 ? durationMs : null,
            currentWinStreak: winIncrement,
            longestWinStreak: winIncrement,
            lastPlayedAt: now,
            meta: updatedMeta,
          },
        });
        return this.serializeStat(created);
      }

      const newCurrentStreak =
        normalizedOutcome === OUTCOME_WIN ? existing.currentWinStreak + 1 : 0;
      const newLongestStreak = Math.max(
        existing.longestWinStreak,
        newCurrentStreak,
      );
      const newBestScore =
        points > 0
          ? Math.max(existing.bestScore ?? 0, points)
          : existing.bestScore;
      const newBestDuration =
        durationMs > 0
          ? Math.min(
              existing.bestDurationMs ?? Number.MAX_SAFE_INTEGER,
              durationMs,
            )
          : existing.bestDurationMs;

      const updated = await tx.gameStat.update({
        where: {
          userId_gameType: {
            userId,
            gameType: payload.gameType,
          },
        },
        data: {
          totalGames: { increment: 1 },
          totalWins: winIncrement ? { increment: winIncrement } : undefined,
          totalLosses: lossIncrement ? { increment: lossIncrement } : undefined,
          totalDraws: drawIncrement ? { increment: drawIncrement } : undefined,
          totalPoints: points ? { increment: points } : undefined,
          totalDurationMs: durationMs ? { increment: durationMs } : undefined,
          currentWinStreak: newCurrentStreak,
          longestWinStreak: newLongestStreak,
          bestScore: newBestScore ?? null,
          bestDurationMs: Number.isFinite(newBestDuration)
            ? newBestDuration
            : existing.bestDurationMs,
          lastPlayedAt: now,
          meta: updatedMeta,
        },
      });

      return this.serializeStat(updated);
    });
  }

  async getSummary(userId) {
    const stats = await this.prisma.gameStat.findMany({
      where: { userId },
      orderBy: [{ updatedAt: "desc" }],
    });

    const serialized = stats.map((stat) => this.serializeStat(stat));

    const overall = serialized.reduce(
      (acc, stat) => {
        acc.totalGames += stat.totalGames;
        acc.totalWins += stat.totalWins;
        acc.totalLosses += stat.totalLosses;
        acc.totalDraws += stat.totalDraws;
        acc.totalPoints += stat.totalPoints;
        acc.totalDurationMs += stat.totalDurationMs;
        acc.bestScore = Math.max(acc.bestScore, stat.bestScore ?? 0);
        if (stat.bestDurationMs != null) {
          acc.bestDurationMs =
            acc.bestDurationMs == null
              ? stat.bestDurationMs
              : Math.min(acc.bestDurationMs, stat.bestDurationMs);
        }
        acc.longestWinStreak = Math.max(
          acc.longestWinStreak,
          stat.longestWinStreak,
        );
        return acc;
      },
      {
        totalGames: 0,
        totalWins: 0,
        totalLosses: 0,
        totalDraws: 0,
        totalPoints: 0,
        totalDurationMs: 0,
        bestScore: 0,
        bestDurationMs: null,
        longestWinStreak: 0,
      },
    );

    overall.averageDurationMs =
      overall.totalGames > 0
        ? Math.round(overall.totalDurationMs / overall.totalGames)
        : 0;
    overall.winRate =
      overall.totalGames > 0 ? overall.totalWins / overall.totalGames : 0;

    return {
      overall,
      games: serialized,
    };
  }

  serializeStat(stat) {
    const totalGames = stat.totalGames ?? 0;
    const totalWins = stat.totalWins ?? 0;
    const totalLosses = stat.totalLosses ?? 0;
    const totalDraws = stat.totalDraws ?? 0;
    const totalPoints = stat.totalPoints ?? 0;
    const totalDurationMs = stat.totalDurationMs ?? 0;
    const bestScore = stat.bestScore ?? null;
    const bestDurationMs = stat.bestDurationMs ?? null;
    const currentWinStreak = stat.currentWinStreak ?? 0;
    const longestWinStreak = stat.longestWinStreak ?? 0;
    const lastPlayedAt = stat.lastPlayedAt ?? null;
    const meta = stat.meta ?? {};

    const averageDurationMs =
      totalGames > 0 ? Math.round(totalDurationMs / totalGames) : 0;
    const winRate = totalGames > 0 ? totalWins / totalGames : 0;

    return {
      gameType: stat.gameType,
      totalGames,
      totalWins,
      totalLosses,
      totalDraws,
      totalPoints,
      totalDurationMs,
      averageDurationMs,
      winRate,
      bestScore,
      bestDurationMs,
      currentWinStreak,
      longestWinStreak,
      lastPlayedAt,
      meta,
    };
  }

  mergeMeta(existing, updates) {
    const base = {
      totalMoves: 0,
      totalMistakes: 0,
      perDifficulty: {},
      lastOutcome: null,
      lastMeta: {},
    };

    const incoming = {
      moves: updates.moves ?? 0,
      mistakes: updates.mistakes ?? 0,
      difficulty: updates.difficulty,
      outcome: updates.outcome ?? null,
      meta: updates.meta ?? {},
    };

    const current = {
      ...base,
      ...(existing && typeof existing === "object" ? existing : {}),
    };

    current.totalMoves = Number(current.totalMoves || 0) + incoming.moves;
    current.totalMistakes =
      Number(current.totalMistakes || 0) + incoming.mistakes;
    current.lastOutcome = incoming.outcome ?? current.lastOutcome;
    current.lastMeta = incoming.meta;

    if (incoming.difficulty) {
      const key = incoming.difficulty;
      const perDifficulty = current.perDifficulty || {};
      perDifficulty[key] = Number(perDifficulty[key] || 0) + 1;
      current.perDifficulty = perDifficulty;
    }

    return current;
  }

  safelyCalculatePoints(payload) {
    try {
      // calculatePoints expects the same payload shape used for scores
      return this.scoresService.calculatePoints({
        gameType: payload.gameType,
        difficulty: payload.difficulty || "EASY",
        durationMs: payload.durationMs ?? 0,
        mistakes: payload.mistakes ?? 0,
        meta: payload.meta || {},
      });
    } catch (error) {
      this.logger?.warn?.(
        { err: error },
        "Failed to calculate points for stats event",
      );
      return 0;
    }
  }
}
