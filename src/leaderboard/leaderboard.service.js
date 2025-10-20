import { createError } from "../common/errors/http-error.js";

const PERIODS = {
  week: 7,
  month: 30,
  all: null,
};
const SCORE_FETCH_MULTIPLIER = 5;

export class LeaderboardService {
  constructor({ prisma }) {
    this.prisma = prisma;
  }

  async getLeaderboard(query) {
    const game = await this.prisma.game.findUnique({
      where: { type: query.game },
    });
    if (!game) {
      throw createError.badRequest("Unsupported game type");
    }

    let since = undefined;
    if (query.period !== "all") {
      const days = PERIODS[query.period];
      if (!days) {
        throw createError.badRequest("Invalid period");
      }
      since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    }

    const take = Math.max(query.limit, query.limit * SCORE_FETCH_MULTIPLIER);

    let scoresRaw = await this.prisma.score.findMany({
      where: {
        gameId: game.id,
        ...(since ? { createdAt: { gte: since } } : {}),
      },
      orderBy: [
        { points: "desc" },
        { durationMs: "asc" },
        { createdAt: "asc" },
      ],
      take,
      include: {
        user: true,
      },
    });

    if (scoresRaw.length === 0 && since) {
      scoresRaw = await this.prisma.score.findMany({
        where: {
          gameId: game.id,
        },
        orderBy: [
          { points: "desc" },
          { durationMs: "asc" },
          { createdAt: "asc" },
        ],
        take,
        include: {
          user: true,
        },
      });
    }

    const uniqueScores = [];
    const seenUserIds = new Set();
    for (const score of scoresRaw) {
      if (seenUserIds.has(score.userId)) continue;
      uniqueScores.push(score);
      seenUserIds.add(score.userId);
      if (uniqueScores.length >= query.limit) break;
    }

    if (uniqueScores.length === 0) {
      const stats = await this.prisma.gameStat.findMany({
        where: { gameType: query.game },
        orderBy: [
          { totalPoints: "desc" },
          { longestWinStreak: "desc" },
          { updatedAt: "desc" },
        ],
        take: query.limit,
        include: {
          user: true,
        },
      });

      return stats.map((stat, index) => ({
        rank: index + 1,
        userId: stat.userId,
        userName: stat.user.displayName,
        points: stat.bestScore ?? stat.totalPoints,
        durationMs: stat.bestDurationMs ?? 0,
        difficulty: "—",
        createdAt: stat.updatedAt,
      }));
    }

    return uniqueScores.slice(0, query.limit).map((score, index) => ({
      rank: index + 1,
      userId: score.userId,
      userName: score.user.displayName,
      points: score.points,
      durationMs: score.durationMs,
      difficulty: score.difficulty,
      createdAt: score.createdAt,
    }));
  }
}
