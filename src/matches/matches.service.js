import { MatchStatus, MatchRole } from "@prisma/client";
import { createError } from "../common/errors/http-error.js";
import {
  createEmptyBoard,
  checkWin,
  boardFull,
  getBoardSize,
  getWinningLine,
} from "../games/caro/caro.engine.js";

const CARO_MARKERS = ["X", "O"];

const LEGACY_MARKER_MAP = {
  HOST: CARO_MARKERS[0],
  HUMAN: CARO_MARKERS[0],
  PLAYER1: CARO_MARKERS[0],
  GUEST: CARO_MARKERS[1],
  AI: CARO_MARKERS[1],
  PLAYER2: CARO_MARKERS[1],
};

function normalizeMarkerValue(raw, fallback) {
  if (!raw && fallback) return fallback;
  const markerString = (raw ?? "").toString().trim();
  if (!markerString) return fallback ?? null;
  const upper = markerString.toUpperCase();
  if (LEGACY_MARKER_MAP[upper]) {
    return LEGACY_MARKER_MAP[upper];
  }
  if (CARO_MARKERS.includes(upper)) {
    return upper;
  }
  if (markerString.length === 1) {
    const single = markerString.toUpperCase();
    if (CARO_MARKERS.includes(single)) {
      return single;
    }
  }
  return fallback ?? null;
}

function nextAvailableMarker(used) {
  for (const marker of CARO_MARKERS) {
    if (!used.has(marker)) {
      return marker;
    }
  }
  return CARO_MARKERS[0];
}

function normalizeCaroStateMarkers(state, participants = []) {
  if (!state) return state;

  const sortedParticipants = Array.isArray(participants)
    ? [...participants].sort((a, b) => {
        if (a.role === MatchRole.HOST && b.role !== MatchRole.HOST) return -1;
        if (a.role !== MatchRole.HOST && b.role === MatchRole.HOST) return 1;
        return new Date(a.joinedAt || 0).getTime() -
          new Date(b.joinedAt || 0).getTime();
      })
    : [];

  const usedMarkers = new Set();
  const assignments = new Map();
  const rawMarkers =
    state.markers && typeof state.markers === "object" ? state.markers : {};

  for (const participant of sortedParticipants) {
    const userId = participant.userId;
    const normalized =
      normalizeMarkerValue(rawMarkers[userId], null) ??
      nextAvailableMarker(usedMarkers);
    assignments.set(userId, normalized);
    usedMarkers.add(normalized);
  }

  for (const [userId, marker] of Object.entries(rawMarkers)) {
    if (assignments.has(userId)) continue;
    const normalized =
      normalizeMarkerValue(marker, null) ?? nextAvailableMarker(usedMarkers);
    assignments.set(userId, normalized);
    usedMarkers.add(normalized);
  }

  const normalizedMarkers = Object.fromEntries(assignments.entries());

  if (Array.isArray(state.moves)) {
    state.moves = state.moves.map((move) => {
      const assigned =
        assignments.get(move.userId) ??
        normalizeMarkerValue(move.marker, null) ??
        nextAvailableMarker(usedMarkers);
      if (!assignments.has(move.userId)) {
        assignments.set(move.userId, assigned);
        normalizedMarkers[move.userId] = assigned;
        usedMarkers.add(assigned);
      }
      return {
        ...move,
        marker: assigned,
      };
    });
  }

  state.markers = normalizedMarkers;
  return state;
}

export class MatchesService {
  constructor({
    prisma,
    redis,
    io,
    metrics,
    logger,
    config,
    scoresService,
    statsService,
  }) {
    this.prisma = prisma;
    this.redis = redis;
    this.io = io;
    this.metrics = metrics;
    this.logger = logger;
    this.config = config;
    this.scoresService = scoresService;
    this.statsService = statsService;
    this.caroStateTtlSeconds = Math.max(
      Number(config?.matches?.caroStateTtlSeconds ?? 6 * 60 * 60),
      60,
    );
  }

  getCaroStateKey(matchId) {
    return `caro:match:${matchId}`;
  }

  async loadCaroState(match) {
    if (!match) return null;
    const key = this.getCaroStateKey(match.id);
    if (this.redis) {
      try {
        const cached = await this.redis.get(key);
        if (cached) {
          this.logger?.debug?.(
            { matchId: match.id },
            "caro:state:cache-hit",
          );
          return JSON.parse(cached);
        }
        this.logger?.debug?.({ matchId: match.id }, "caro:state:cache-miss");
      } catch (error) {
        this.logger?.warn(
          { err: error, matchId: match.id },
          "Failed to read Caro state from redis",
        );
      }
    }

    const caroConfig = match.config?.caro || {};
    const ready = {};
    if (Array.isArray(match.participants)) {
      for (const participant of match.participants) {
        ready[participant.userId] = !!participant.ready;
      }
    }

    const state = normalizeCaroStateMarkers({
      boardSize: caroConfig.boardSize || getBoardSize(),
      moves: Array.isArray(caroConfig.moves) ? caroConfig.moves : [],
      markers: caroConfig.markers || {},
      nextTurnUserId: caroConfig.nextTurnUserId || null,
      winnerUserId: caroConfig.winnerUserId || null,
      status:
        caroConfig.status ||
        (match.status === MatchStatus.LIVE ? "ONGOING" : "LOBBY"),
      winningLine: caroConfig.winningLine || [],
      difficulty: caroConfig.difficulty || "MEDIUM",
      ready,
      startedAt:
        caroConfig.startedAt ||
        (match.startedAt ? new Date(match.startedAt).toISOString() : null),
    }, match.participants || []);

    this.logger?.debug?.({ matchId: match.id }, "caro:state:rebuild-from-db");
    await this.saveCaroState(match.id, state);
    return state;
  }

  async saveCaroState(matchId, state) {
    if (!this.redis || !matchId || !state) return;
    try {
      await this.redis.set(
        this.getCaroStateKey(matchId),
        JSON.stringify(state),
        "EX",
        this.caroStateTtlSeconds,
      );
      this.logger?.debug?.({ matchId }, "caro:state:saved");
    } catch (error) {
      this.logger?.warn(
        { err: error, matchId },
        "Failed to persist Caro state to redis",
      );
    }
  }

  async clearCaroState(matchId) {
    if (!this.redis || !matchId) return;
    try {
      await this.redis.del(this.getCaroStateKey(matchId));
    } catch (error) {
      this.logger?.warn(
        { err: error, matchId },
        "Failed to clear Caro state in redis",
      );
    } finally {
      this.logger?.debug?.({ matchId }, "caro:state:cleared");
    }
  }

  async createFromInvite(invite, guestUserId) {
    const existing = await this.prisma.match.findUnique({
      where: { inviteId: invite.id },
    });
    if (existing) {
      return this.getMatch(existing.id);
    }

    const maxConcurrent = this.config?.matches?.maxConcurrent;
    const lobbyTtlMinutes = this.config?.matches?.lobbyTtlMinutes;
    const lobbyCutoff =
      lobbyTtlMinutes && lobbyTtlMinutes > 0
        ? new Date(Date.now() - lobbyTtlMinutes * 60 * 1000)
        : null;

    if (maxConcurrent && maxConcurrent > 0) {
      const statusFilters = [{ status: MatchStatus.LIVE }];
      if (lobbyCutoff) {
        statusFilters.push({
          status: MatchStatus.LOBBY,
          createdAt: { gte: lobbyCutoff },
        });
      } else {
        statusFilters.push({ status: MatchStatus.LOBBY });
      }

      const baseFilter = {
        OR: statusFilters,
      };

      const [hostActive, guestActive] = await Promise.all([
        this.prisma.match.count({
          where: {
            ...baseFilter,
            participants: {
              some: { userId: invite.fromUserId },
            },
          },
        }),
        this.prisma.match.count({
          where: {
            ...baseFilter,
            participants: {
              some: { userId: guestUserId },
            },
          },
        }),
      ]);

      if (hostActive >= maxConcurrent) {
        throw createError.badRequest(
          "Host has reached maximum concurrent matches",
        );
      }
      if (guestActive >= maxConcurrent) {
        throw createError.badRequest(
          "Guest has reached maximum concurrent matches",
        );
      }
    }

    const config = this.buildInitialConfig(invite, guestUserId);

    const match = await this.prisma.match.create({
      data: {
        gameType: invite.gameType,
        status: MatchStatus.LOBBY,
        inviteId: invite.id,
        seed: invite.payload?.seed ?? null,
        config,
        participants: {
          createMany: {
            data: [
              {
                userId: invite.fromUserId,
                role: MatchRole.HOST,
                ready: false,
              },
              {
                userId: guestUserId,
                role: MatchRole.GUEST,
                ready: false,
              },
            ],
          },
        },
      },
    });

    if (invite.gameType === "CARO") {
      const caroConfig = config.caro;
      const ready = {
        [invite.fromUserId]: false,
        [guestUserId]: false,
      };
      await this.saveCaroState(match.id, {
        boardSize: caroConfig.boardSize,
        moves: [],
        markers: caroConfig.markers,
        nextTurnUserId: caroConfig.nextTurnUserId,
        winnerUserId: null,
        status: "LOBBY",
        winningLine: [],
        difficulty: caroConfig.difficulty || "MEDIUM",
        ready,
        startedAt: null,
      });
    }

    await this.emitMatchUpdate(match.id);
    if (invite.gameType === "CARO") {
      await this.emitCaroState(match.id);
    }

    return this.getMatch(match.id);
  }

  buildInitialConfig(invite, guestUserId) {
    const base = invite.payload
      ? JSON.parse(JSON.stringify(invite.payload))
      : {};
    if (invite.gameType === "CARO") {
      const rawPayload =
        invite.payload && typeof invite.payload === "object"
          ? invite.payload
          : {};
      const incoming =
        rawPayload.caro && typeof rawPayload.caro === "object"
          ? rawPayload.caro
          : rawPayload;
      const difficulty =
        typeof incoming.difficulty === "string"
          ? incoming.difficulty.toUpperCase()
          : typeof rawPayload.difficulty === "string"
            ? rawPayload.difficulty.toUpperCase()
            : "MEDIUM";
      base.caro = {
        boardSize: getBoardSize(),
        moves: [],
        nextTurnUserId: invite.fromUserId,
        status: "LOBBY",
        winnerUserId: null,
        winningLine: [],
        difficulty,
        markers: {
          [invite.fromUserId]: CARO_MARKERS[0],
          [guestUserId]: CARO_MARKERS[1],
        },
      };
    }
    return base;
  }

  async getMatch(matchId) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        participants: {
          include: {
            user: true,
          },
        },
        invite: true,
      },
    });
    if (!match) {
      throw createError.notFound("Match not found");
    }
    if (match.gameType === "CARO") {
      const caroState = await this.loadCaroState(match);
      match.config = {
        ...(match.config || {}),
        caro: caroState,
      };
      if (caroState?.ready) {
        match.participants = match.participants.map((participant) => ({
          ...participant,
          ready:
            caroState.ready[participant.userId] ?? participant.ready ?? false,
        }));
      }
    }
    return this.serializeMatch(match);
  }

  async setReady(userId, matchId, ready) {
    const participant = await this.prisma.matchParticipant.findUnique({
      where: {
        matchId_userId: {
          matchId,
          userId,
        },
      },
      include: {
        match: {
          include: {
            participants: true,
          },
        },
      },
    });

    if (!participant) {
      throw createError.notFound("Participant not found");
    }
    if (participant.match.status !== MatchStatus.LOBBY) {
      throw createError.badRequest("Match already started or finished");
    }
    const gameType = participant.match.gameType;
    let caroStateEmitted = false;

    this.logger?.debug?.({
      event: "caro:setReady:beforePersist",
      matchId,
      userId,
      ready,
      gameType,
    });
    await this.prisma.matchParticipant.update({
      where: {
        matchId_userId: {
          matchId,
          userId,
        },
      },
      data: { ready },
    });

    let caroState =
      gameType === "CARO" ? await this.loadCaroState(participant.match) : null;
    if (caroState) {
      const readyState = { ...(caroState.ready || {}) };
      readyState[userId] = ready;
      caroState.ready = readyState;
      if (!ready) {
        caroState.status = "LOBBY";
      }
    }

    const readyParticipants = await this.prisma.matchParticipant.findMany({
      where: { matchId },
      select: { ready: true },
    });

    this.logger?.debug?.({
      event: "caro:setReady:loaded",
      matchId,
      userId,
      ready,
      caroState,
    });

    const allReady = readyParticipants.every((p) => p.ready);
    this.logger?.debug?.({
      event: "caro:setReady:readyCheck",
      matchId,
      userId,
      ready,
      allReady,
      readyParticipants,
      caroState,
    });
    if (allReady) {
      const startedAt = new Date();
      const config =
        participant.match.config != null
          ? JSON.parse(JSON.stringify(participant.match.config))
          : {};
      let configUpdate = null;
      if (participant.match.gameType === "CARO" && config.caro) {
        config.caro.status = "ONGOING";
        config.caro.startedAt = startedAt.toISOString();
        configUpdate = config;
      }

      const updatedMatch = await this.prisma.match.update({
        where: { id: matchId },
        data: {
          status: MatchStatus.LIVE,
          startedAt,
          ...(configUpdate ? { config: configUpdate } : {}),
        },
      });
      if (this.metrics?.matchesStartedCounter) {
        this.metrics.matchesStartedCounter.inc({
          gameType: updatedMatch.gameType,
        });
      }
      await this.emitMatchEvent(matchId, "match:start", {
        matchId,
        gameType: updatedMatch.gameType,
        seed: updatedMatch.seed,
        config: updatedMatch.config,
      });
      if (caroState) {
        normalizeCaroStateMarkers(caroState, participant.match.participants);
        caroState.status = "ONGOING";
        caroState.startedAt = startedAt.toISOString();
        await this.saveCaroState(matchId, caroState);
        this.logger?.debug?.({
          event: "caro:setReady:allReady",
          matchId,
          readyState: caroState.ready,
          status: caroState.status,
        });
        if (configUpdate && gameType === "CARO") {
          await this.emitCaroState(matchId);
          caroStateEmitted = true;
        }
      }
    }

    await this.emitMatchUpdate(matchId);
    if (gameType === "CARO" && caroState) {
      if (!caroStateEmitted) {
        normalizeCaroStateMarkers(caroState, participant.match.participants);
        await this.saveCaroState(matchId, caroState);
      }
      this.logger?.debug?.({
        matchId,
        userId,
        readyState: caroState.ready,
        status: caroState.status,
      }, "caro:ready:update");
      await this.emitCaroState(matchId);
    }
  }

  async cancelMatch(userId, matchId) {
    const match = await this.getMatch(matchId);
    const host = match.participants.find((p) => p.role === MatchRole.HOST);
    if (!host || host.userId !== userId) {
      throw createError.forbidden("Only the host can cancel match");
    }
    if (match.status !== MatchStatus.LOBBY) {
      throw createError.badRequest("Cannot cancel after start");
    }

    await this.prisma.match.update({
      where: { id: matchId },
      data: {
        status: MatchStatus.CANCELED,
      },
    });

    if (this.metrics?.matchesFinishedCounter) {
      this.metrics.matchesFinishedCounter.inc({
        gameType: match.gameType,
        result: "canceled",
      });
    }

    await this.emitMatchEvent(matchId, "match:finish", {
      matchId,
      reason: "canceled",
    });
    await this.emitMatchUpdate(matchId);
  }

  async finishMatch(matchId, payload) {
    const match = await this.getMatch(matchId);
    if (match.status === MatchStatus.FINISHED) {
      return match;
    }

    const updateData = {
      status: MatchStatus.FINISHED,
      finishedAt: new Date(),
    };
    if (payload?.caroState) {
      updateData.config = {
        ...(match.config || {}),
        caro: payload.caroState,
      };
    }

    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: updateData,
    });

    if (this.metrics?.matchesFinishedCounter) {
      this.metrics.matchesFinishedCounter.inc({
        gameType: updated.gameType,
        result: payload?.result || "completed",
      });
    }

    await this.emitMatchEvent(matchId, "match:finish", {
      matchId,
      winnerUserId: payload?.winnerUserId || null,
      reason: payload?.reason || "completed",
    });

    await this.emitMatchUpdate(matchId);
    if (payload?.caroState) {
      normalizeCaroStateMarkers(
        payload.caroState,
        match.participants || [],
      );
      await this.saveCaroState(matchId, payload.caroState);
    } else if (match.gameType === "CARO") {
      await this.clearCaroState(matchId);
    }

    return this.getMatch(matchId);
  }

  async recordCaroMove(matchId, userId, move) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        participants: {
          include: {
            user: true,
          },
        },
        invite: true,
      },
    });

    if (!match) {
      throw createError.notFound("Match not found");
    }

    if (match.gameType !== "CARO") {
      throw createError.badRequest("Not a Caro match");
    }

    const participants = [...match.participants].sort((a, b) => {
      if (a.role === MatchRole.HOST && b.role !== MatchRole.HOST) return -1;
      if (a.role !== MatchRole.HOST && b.role === MatchRole.HOST) return 1;
      return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
    });

    const participantIds = participants.map(
      (participant) => participant.userId,
    );
    if (!participantIds.includes(userId)) {
      throw createError.forbidden("Not a participant of match");
    }

    const caroState = await this.loadCaroState({
      ...match,
      participants,
    });
    const boardSize = caroState?.boardSize || getBoardSize();
    const markers = {
      ...(caroState?.markers || {}),
    };
    if (participants[0] && !markers[participants[0].userId]) {
      markers[participants[0].userId] = CARO_MARKERS[0];
    }
    if (participants[1] && !markers[participants[1].userId]) {
      markers[participants[1].userId] = CARO_MARKERS[1];
    }
    const difficulty =
      typeof caroState?.difficulty === "string"
        ? caroState.difficulty.toUpperCase()
        : "MEDIUM";

    const moves = Array.isArray(caroState?.moves) ? [...caroState.moves] : [];
    const nextTurnUserId =
      caroState?.nextTurnUserId ?? participants[0].userId;
    if (nextTurnUserId !== userId) {
      throw createError.badRequest("Not your turn");
    }

    const x = Number(move?.x);
    const y = Number(move?.y);
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw createError.badRequest("Invalid move coordinates");
    }

    if (x < 0 || y < 0 || x >= boardSize || y >= boardSize) {
      throw createError.badRequest("Move out of bounds");
    }

    const board = createEmptyBoard();
    for (const existing of moves) {
      const fallbackMarker =
        markers[existing.userId] ??
        (participants[0]?.userId === existing.userId
          ? CARO_MARKERS[0]
          : CARO_MARKERS[1]);
      const normalizedExistingMarker =
        normalizeMarkerValue(existing.marker, fallbackMarker) ||
        fallbackMarker;
      markers[existing.userId] = normalizedExistingMarker;
      board[existing.x][existing.y] = normalizedExistingMarker;
    }

    if (board[x][y]) {
      throw createError.badRequest("Cell already occupied");
    }

    if (!markers[userId]) {
      markers[userId] =
        userId === participants[0].userId
          ? CARO_MARKERS[0]
          : CARO_MARKERS[1];
    }
    const marker = markers[userId];
    board[x][y] = marker;

    const newMove = {
      x,
      y,
      userId,
      marker,
      playedAt: new Date().toISOString(),
    };

    moves.push(newMove);

    const win = checkWin(board, x, y, marker);
    const winningLine = win ? getWinningLine(board, x, y, marker) : [];
    const draw = !win && boardFull(board);

    const opponentIndex =
      (participantIds.indexOf(userId) + 1) % participantIds.length;
    const nextPlayer = win || draw ? null : participantIds[opponentIndex];

    const updatedState = {
      difficulty,
      boardSize,
      moves,
      markers,
      nextTurnUserId: nextPlayer,
      winnerUserId: win ? userId : null,
      status: win ? "WIN" : draw ? "DRAW" : "ONGOING",
      winningLine,
      ready: caroState?.ready || {},
      startedAt: caroState?.startedAt || null,
    };

    const normalizedState = normalizeCaroStateMarkers(
      {
        ...updatedState,
      },
      participants,
    );

    await this.saveCaroState(matchId, normalizedState);
    await this.emitCaroState(matchId);

    let finalMatch = null;

    if (win) {
      finalMatch = await this.finishMatch(matchId, {
        winnerUserId: userId,
        result: "completed",
        reason: "completed",
        caroState: normalizedState,
      });
    } else if (draw) {
      finalMatch = await this.finishMatch(matchId, {
        result: "draw",
        reason: "draw",
        caroState: normalizedState,
      });
    }

    if (finalMatch) {
      await this.createCaroScores(finalMatch, normalizedState);
    }

    return {
      status: normalizedState.status,
      winnerUserId: normalizedState.winnerUserId,
      draw: normalizedState.status === "DRAW" ? true : draw,
      nextTurnUserId: normalizedState.nextTurnUserId,
      moves: normalizedState.moves,
      winningLine: normalizedState.winningLine,
    };
  }

  async emitCaroState(matchId) {
    if (!this.io) return;
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        participants: {
          include: {
            user: true,
          },
        },
      },
    });
    if (!match) return;

    const caroState = await this.loadCaroState(match);
    if (!caroState) return;

    const payload = {
      matchId,
      boardSize: caroState.boardSize || getBoardSize(),
      moves: Array.isArray(caroState.moves) ? caroState.moves : [],
      nextTurnUserId: caroState.nextTurnUserId || null,
      status: caroState.status || "ONGOING",
      winnerUserId: caroState.winnerUserId || null,
      draw: caroState.status === "DRAW" || false,
      winningLine: caroState.winningLine || [],
      markers: caroState.markers || {},
      participants: match.participants.map((participant) => ({
        userId: participant.userId,
        displayName: participant.user?.displayName || "Player",
        role: participant.role,
        ready: caroState.ready?.[participant.userId] ?? participant.ready,
      })),
      difficulty: caroState.difficulty || "MEDIUM",
    };

    this.io.to(`match:${matchId}`).emit("caro:state", payload);
  }

  async createCaroScores(match, caroState) {
    if (!this.scoresService || !match || !match.participants?.length) {
      return;
    }

    const moves = Array.isArray(caroState?.moves) ? caroState.moves : [];
    if (moves.length === 0) {
      return;
    }
    const winnerUserId = caroState?.winnerUserId || null;
    const isDraw =
      caroState?.status === "DRAW" || caroState?.draw || (!winnerUserId && moves.length > 0);

    const startedAt = match.startedAt ? new Date(match.startedAt) : null;
    const finishedAt = match.finishedAt ? new Date(match.finishedAt) : new Date();
    const durationMs =
      startedAt && finishedAt
        ? Math.max(0, finishedAt.getTime() - startedAt.getTime())
        : 0;

    const difficulty =
      typeof caroState?.difficulty === "string"
        ? caroState.difficulty.toUpperCase()
        : "MEDIUM";

    await Promise.all(
      match.participants.map(async (participant) => {
        if (participant.scoreId) {
          return;
        }

        const userId = participant.userId;
        const myMoves = moves.filter((move) => move.userId === userId).length;
        const opponentMoves = moves.length - myMoves;

        let scoreResult = "DRAW";
        if (winnerUserId) {
          scoreResult = winnerUserId === userId ? "WIN" : "LOSE";
        } else if (!isDraw) {
          scoreResult = "DRAW";
        }

        const statsOutcome = scoreResult === "LOSE" ? "LOSS" : scoreResult;

        const idempotencyKey = `match:${match.id}:caro:${userId}`;

        try {
          const score = await this.scoresService.createScore(
            userId,
            {
              gameType: "CARO",
              difficulty,
              durationMs,
              mistakes: 0,
              meta: {
                matchId: match.id,
                result: scoreResult,
                myMoves,
                opponentMoves,
              },
            },
            idempotencyKey,
          );

          await this.prisma.matchParticipant.update({
            where: {
              matchId_userId: {
                matchId: match.id,
                userId,
              },
            },
            data: {
              scoreId: score.id,
            },
          });

          if (this.statsService) {
            await this.statsService.recordEvent(userId, {
              gameType: "CARO",
              difficulty,
              outcome: statsOutcome,
              durationMs,
              moves: myMoves,
              mistakes: 0,
              points: score.points,
              meta: {
                opponentMoves,
                matchId: match.id,
              },
            });
          }
        } catch (error) {
          this.logger?.warn(
            { err: error, matchId: match.id, userId },
            "Failed to record Caro score",
          );
        }
      }),
    );
  }

  async recordRaceSubmission(matchId, userId, submission) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        participants: true,
      },
    });

    if (!match) {
      throw createError.notFound("Match not found");
    }

    const baseConfig = match.config
      ? JSON.parse(JSON.stringify(match.config))
      : {};
    const raceState = baseConfig.race ?? {};
    const submissions = raceState.submissions ?? {};

    const existing = submissions[userId] ?? {};
    const record = {
      points: submission.points ?? 0,
      durationMs: submission.durationMs ?? null,
      mistakes: submission.mistakes ?? 0,
      submittedAt: submission.submittedAt
        ? new Date(submission.submittedAt).toISOString()
        : new Date().toISOString(),
    };

    const attempts = (existing.attempts ?? 0) + 1;
    const totalDurationMs =
      (existing.totalDurationMs ?? 0) + (record.durationMs ?? 0);

    const previousBest = existing.best ?? null;
    const best =
      !previousBest ||
      record.points > (previousBest.points ?? 0) ||
      (record.points === (previousBest.points ?? 0) &&
        (record.mistakes ?? Number.MAX_SAFE_INTEGER) <
          (previousBest.mistakes ?? Number.MAX_SAFE_INTEGER)) ||
      (record.points === (previousBest.points ?? 0) &&
        (record.mistakes ?? Number.MAX_SAFE_INTEGER) ===
          (previousBest.mistakes ?? Number.MAX_SAFE_INTEGER) &&
        (record.durationMs ?? Number.MAX_SAFE_INTEGER) <
          (previousBest.durationMs ?? Number.MAX_SAFE_INTEGER))
        ? record
        : previousBest;

    submissions[userId] = {
      attempts,
      totalDurationMs,
      best,
      last: record,
    };

    baseConfig.race = {
      ...raceState,
      submissions,
    };

    await this.prisma.match.update({
      where: { id: matchId },
      data: { config: baseConfig },
    });

    const participantIds = match.participants.map(
      (participant) => participant.userId,
    );
    const completed = participantIds.every((id) => submissions[id]?.best);

    let winnerUserId = null;
    let draw = false;

    if (completed && participantIds.length >= 2) {
      const ranked = participantIds
        .map((id) => ({
          userId: id,
          stats: submissions[id]?.best ?? {},
        }))
        .sort((a, b) => {
          const aStats = a.stats || {};
          const bStats = b.stats || {};

          const pointsDiff = (bStats.points ?? 0) - (aStats.points ?? 0);
          if (pointsDiff !== 0) {
            return pointsDiff;
          }

          const mistakeDiff = (aStats.mistakes ?? 0) - (bStats.mistakes ?? 0);
          if (mistakeDiff !== 0) {
            return mistakeDiff;
          }

          const aDuration = aStats.durationMs ?? Number.MAX_SAFE_INTEGER;
          const bDuration = bStats.durationMs ?? Number.MAX_SAFE_INTEGER;
          if (aDuration !== bDuration) {
            return aDuration - bDuration;
          }

          const aSubmitted = aStats.submittedAt
            ? new Date(aStats.submittedAt).getTime()
            : Number.MAX_SAFE_INTEGER;
          const bSubmitted = bStats.submittedAt
            ? new Date(bStats.submittedAt).getTime()
            : Number.MAX_SAFE_INTEGER;
          if (aSubmitted !== bSubmitted) {
            return aSubmitted - bSubmitted;
          }

          return 0;
        });

      const top = ranked[0];

      const isTie = ranked.every((entry) => {
        const stats = entry.stats || {};
        return (
          (stats.points ?? 0) === (top.stats?.points ?? 0) &&
          (stats.mistakes ?? 0) === (top.stats?.mistakes ?? 0) &&
          (stats.durationMs ?? Number.MAX_SAFE_INTEGER) ===
            (top.stats?.durationMs ?? Number.MAX_SAFE_INTEGER)
        );
      });

      if (isTie) {
        draw = true;
      } else {
        winnerUserId = top.userId;
      }
    }

    return {
      submissions,
      completed,
      winnerUserId: draw ? null : winnerUserId,
      draw,
      config: baseConfig,
    };
  }

  async emitMatchUpdate(matchId) {
    if (!this.io) return;
    const state = await this.getMatch(matchId);
    const payload = {
      matchId,
      status: state.status,
      participants: state.participants.map((participant) => ({
        userId: participant.userId,
        displayName: participant.displayName,
        role: participant.role,
        ready: participant.ready,
      })),
      config: state.config,
    };
    
    // Emit to match room (for users already in lobby)
    this.io.to(`match:${matchId}`).emit("lobby:state", payload);
    this.io.to(`match:${matchId}`).emit("lobby:update", payload);
    
    // Also emit directly to each participant's user room
    // This ensures they get the update even if they haven't joined the match room yet
    state.participants.forEach((participant) => {
      this.io.to(`user:${participant.userId}`).emit("match:update", payload);
    });
  }

  async emitMatchEvent(matchId, event, payload) {
    if (!this.io) return;
    this.io.to(`match:${matchId}`).emit(event, payload);
  }

  async joinLobby(matchId, socket) {
    const match = await this.getMatch(matchId);
    const isParticipant = match.participants.some(
      (participant) => participant.userId === socket.data.userId,
    );
    if (!isParticipant) {
      throw createError.forbidden("Not a participant of match");
    }
    socket.join(`match:${matchId}`);
    await this.emitMatchUpdate(matchId);
    if (match.gameType === "CARO") {
      await this.emitCaroState(matchId);
    }
    return match;
  }

  serializeMatch(match) {
    return {
      id: match.id,
      gameType: match.gameType,
      seed: match.seed,
      config: match.config,
      status: match.status,
      createdAt: match.createdAt,
      startedAt: match.startedAt,
      finishedAt: match.finishedAt,
      inviteId: match.inviteId,
      participants:
        match.participants?.map((participant) => ({
          id: participant.id,
          userId: participant.userId,
          displayName: participant.user?.displayName,
          role: participant.role,
          ready: participant.ready,
          scoreId: participant.scoreId,
          joinedAt: participant.joinedAt,
        })) || [],
      invite: match.invite
        ? {
            id: match.invite.id,
            code: match.invite.code,
            fromUserId: match.invite.fromUserId,
            toUserId: match.invite.toUserId,
            payload: match.invite.payload,
            status: match.invite.status,
            expiresAt: match.invite.expiresAt,
          }
        : null,
    };
  }
}
