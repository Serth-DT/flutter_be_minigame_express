import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { asValue } from "awilix";
import { MatchStatus } from "@prisma/client";

export function setupSocketServer(server, container) {
  const config = container.resolve("config");
  const logger = container.resolve("logger");
  const metrics = container.resolve("metrics");

  const io = new Server(server, {
    cors: {
      origin: config.corsOrigins.length > 0 ? config.corsOrigins : true,
      credentials: true,
    },
  });

  // Register io vào container để các service khác có thể sử dụng
  container.register({
    io: asValue(io.of(config.websocket.namespace))
  });

  const namespace = io.of(config.websocket.namespace);

  namespace.use((socket, next) => {
    try {
      const tokenFromHeader = socket.handshake.headers.authorization;
      const tokenFromAuth = socket.handshake.auth?.token;
      const token =
        tokenFromAuth ||
        (tokenFromHeader ? tokenFromHeader.replace(/^Bearer\s+/i, "") : null);

      if (!token) {
        return next(new Error("Unauthorized"));
      }

      const payload = jwt.verify(token, config.jwt.accessSecret);
      socket.data.userId = payload.sub;
      socket.data.tokenPayload = payload;

      return next();
    } catch (error) {
      logger.warn({ err: error }, "Socket authentication failed");
      return next(new Error("Unauthorized"));
    }
  });

  const presenceService = container.resolve("presenceService");

  async function broadcastPresence(userId, isOnline) {
    const scope = container.createScope();
    try {
      const friendsService = scope.resolve("friendsService");
      const friendIds = await friendsService.getFriendUserIds(userId);

      if (friendIds.length === 0) {
        return;
      }

      const payload = { userId, isOnline };
      logger.debug({ userId, isOnline, friendCount: friendIds.length }, "Broadcasting presence");

      // Emit tới chính user (để UI cập nhật trạng thái của chính mình)
      namespace.to(`user:${userId}`).emit("presence:update", payload);

      // Emit tới tất cả bạn bè
      friendIds.forEach((friendId) => {
        try {
          namespace.to(`user:${friendId}`).emit("presence:update", payload);
        } catch (emitError) {
          logger.warn({ userId, friendId, error: emitError }, "Failed to emit presence to friend");
        }
      });
    } catch (error) {
      logger.warn({ err: error, userId }, "Failed to broadcast presence");
    } finally {
      if (typeof scope.dispose === "function") {
        scope.dispose();
      }
    }
  }

  namespace.on("connection", (socket) => {
    metrics.wsConnectionsGauge.inc();
    const userRoom = `user:${socket.data.userId}`;
    socket.join(userRoom);
    logger.debug(
      { socketId: socket.id, userId: socket.data.userId },
      "WebSocket connected",
    );

    presenceService.addConnection(socket.data.userId, socket.id);
    broadcastPresence(socket.data.userId, true);

    socket.on("chat:send", async (payload, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const chatService = scope.resolve("chatService");
        const message = await chatService.sendMessage(
          socket.data.userId,
          payload,
        );
        callback?.({ ok: true, message });
      } catch (error) {
        logger.warn({ err: error }, "Chat send failed");
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === "function") {
          scope.dispose();
        }
      }
    });

    socket.on("lobby:join", async ({ matchId }, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const matchesService = scope.resolve("matchesService");
        await matchesService.joinLobby(matchId, socket);
        callback?.({ ok: true });
      } catch (error) {
        logger.warn({ err: error }, "Lobby join failed");
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === "function") {
          scope.dispose();
        }
      }
    });

    socket.on("lobby:ready", async ({ matchId, ready }, callback) => {
      const scope = container.createScope();
      try {
        const matchesService = scope.resolve("matchesService");
        await matchesService.setReady(socket.data.userId, matchId, !!ready);
        callback?.({ ok: true });
      } catch (error) {
        logger.warn({ err: error }, "Set ready failed");
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === "function") {
          scope.dispose();
        }
      }
    });

    socket.on("caro:move", async ({ matchId, x, y }, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const matchesService = scope.resolve("matchesService");
        const match = await matchesService.getMatch(matchId);
        const participant = match.participants.find(
          (p) => p.userId === socket.data.userId,
        );
        if (!participant) {
          throw new Error("Not a participant of this match");
        }
        if (match.status === MatchStatus.FINISHED) {
          throw new Error("Match already finished");
        }

        socket.join(`match:${matchId}`);
        await matchesService.recordCaroMove(matchId, socket.data.userId, {
          x,
          y,
        });
        callback?.({ ok: true });
      } catch (error) {
        logger.warn({ err: error }, "Caro move failed");
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === "function") {
          scope.dispose();
        }
      }
    });

    socket.on(
      "race:progress",
      async ({ matchId, timeMs, mistakes }, callback) => {
        const scope = container.createScope();
        scope.register({ socket: asValue(socket) });
        try {
          const matchesService = scope.resolve("matchesService");
          const match = await matchesService.getMatch(matchId);
          const participant = match.participants.find(
            (p) => p.userId === socket.data.userId,
          );
          if (!participant) {
            throw new Error("Not a participant of this match");
          }

          socket.join(`match:${matchId}`);

          namespace.to(`match:${matchId}`).emit("race:update", {
            matchId,
            userId: socket.data.userId,
            timeMs,
            mistakes,
            status: "PROGRESS",
          });

          callback?.({ ok: true });
        } catch (error) {
          logger.warn({ err: error }, "Race progress failed");
          callback?.({ ok: false, error: error.message });
        } finally {
          if (typeof scope.dispose === "function") {
            scope.dispose();
          }
        }
      },
    );

    socket.on("race:submit", async ({ matchId, payload }, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const matchesService = scope.resolve("matchesService");
        const match = await matchesService.getMatch(matchId);
        const participant = match.participants.find(
          (p) => p.userId === socket.data.userId,
        );
        if (!participant) {
          throw new Error("Not a participant of this match");
        }
        if (match.status === MatchStatus.FINISHED) {
          throw new Error("Match already finished");
        }

        socket.join(`match:${matchId}`);

        const gameType = match.gameType;
        let points = 0;
        let durationMs = payload?.durationMs;
        let mistakes = payload?.mistakes ?? 0;

        switch (gameType) {
          case "SUDOKU": {
            const sudokuService = scope.resolve("sudokuService");
            const result = await sudokuService.submitSolution(
              socket.data.userId,
              payload,
            );
            if (!result.valid) {
              throw new Error("Invalid solution");
            }
            points = result.points;
            durationMs = payload.durationMs;
            mistakes = payload.mistakes;
            break;
          }
          case "PUZZLE": {
            const puzzleService = scope.resolve("puzzleService");
            const result = await puzzleService.submit(
              socket.data.userId,
              payload,
            );
            points = result.points;
            durationMs = payload.durationMs;
            mistakes = payload.mistakes;
            break;
          }
          case "RUBIK": {
            const scoresService = scope.resolve("scoresService");
            const score = await scoresService.createScore(
              socket.data.userId,
              {
                gameType: "RUBIK",
                difficulty: payload.difficulty || "MEDIUM",
                durationMs: payload.durationMs,
                mistakes: payload.mistakes || 0,
                meta: {
                  hintsUsed: payload.hintsUsed || 0,
                  scramble: payload.scramble || null,
                },
              },
              `race:rubik:${matchId}:${socket.data.userId}`,
            );
            points = score.points;
            durationMs = payload.durationMs;
            mistakes = payload.mistakes || 0;
            break;
          }
          default:
            throw new Error("Unsupported race game");
        }

        const submissionSummary = await matchesService.recordRaceSubmission(
          matchId,
          socket.data.userId,
          {
            points,
            durationMs,
            mistakes,
          },
        );

        const playerSummary = submissionSummary.submissions[socket.data.userId];

        namespace.to(`match:${matchId}`).emit("race:update", {
          matchId,
          userId: socket.data.userId,
          status: submissionSummary.completed ? "COMPLETED" : "FINISHED",
          completed: submissionSummary.completed,
          points,
          durationMs,
          mistakes,
          attempts: playerSummary?.attempts ?? 1,
          totalDurationMs: playerSummary?.totalDurationMs ?? durationMs ?? 0,
          best: playerSummary?.best ?? null,
          leaderboard: Object.entries(submissionSummary.submissions).map(
            ([participantId, stats]) => ({
              userId: participantId,
              attempts: stats.attempts,
              totalDurationMs: stats.totalDurationMs,
              best: stats.best,
            }),
          ),
          draw: submissionSummary.draw || false,
          winnerUserId: submissionSummary.winnerUserId || null,
          gameType,
        });

        if (submissionSummary.completed) {
          await matchesService.finishMatch(matchId, {
            winnerUserId: submissionSummary.winnerUserId || undefined,
            result: submissionSummary.draw ? "draw" : "completed",
            reason: submissionSummary.draw ? "draw" : "completed",
          });
        }

        callback?.({ ok: true, points });
      } catch (error) {
        logger.warn({ err: error }, "Race submit failed");
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === "function") {
          scope.dispose();
        }
      }
    });

    // Handle heartbeat ping from mobile clients (especially Android)
    socket.on("ping", (data) => {
      logger.debug({ userId: socket.data.userId, timestamp: data?.timestamp }, "Heartbeat ping received");
      socket.emit("pong", {
        timestamp: Date.now(),
        originalTimestamp: data?.timestamp,
        serverTime: Date.now()
      });
    });

    socket.on("disconnect", (reason) => {
      metrics.wsConnectionsGauge.dec();
      logger.info({ socketId: socket.id, reason }, "WebSocket disconnected");
      const remaining = presenceService.removeConnection(
        socket.data.userId,
        socket.id,
      );
      if (remaining === 0) {
        broadcastPresence(socket.data.userId, false);
      }
    });
  });

  container.register({
    io: asValue(namespace),
  });

  return namespace;
}
