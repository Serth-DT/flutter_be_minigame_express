import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { asValue } from 'awilix';
import { MatchStatus } from '@prisma/client';

export function setupSocketServer(server, container) {
  const config = container.resolve('config');
  const logger = container.resolve('logger');
  const metrics = container.resolve('metrics');

  const io = new Server(server, {
    cors: {
      origin: config.corsOrigins.length > 0 ? config.corsOrigins : true,
      credentials: true
    }
  });

  const namespace = io.of(config.websocket.namespace);

  namespace.use((socket, next) => {
    try {
      const tokenFromHeader = socket.handshake.headers.authorization;
      const tokenFromAuth = socket.handshake.auth?.token;
      const token = tokenFromAuth || (tokenFromHeader ? tokenFromHeader.replace(/^Bearer\s+/i, '') : null);

      if (!token) {
        return next(new Error('Unauthorized'));
      }

      const payload = jwt.verify(token, config.jwt.accessSecret);
      socket.data.userId = payload.sub;
      socket.data.tokenPayload = payload;

      return next();
    } catch (error) {
      logger.warn({ err: error }, 'Socket authentication failed');
      return next(new Error('Unauthorized'));
    }
  });

  namespace.on('connection', (socket) => {
    metrics.wsConnectionsGauge.inc();
    const userRoom = `user:${socket.data.userId}`;
    socket.join(userRoom);
    logger.info({ socketId: socket.id, userId: socket.data.userId }, 'WebSocket connected');

    socket.on('chat:send', async (payload, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const chatService = scope.resolve('chatService');
        const message = await chatService.sendMessage(socket.data.userId, payload);
        callback?.({ ok: true, message });
      } catch (error) {
        logger.warn({ err: error }, 'Chat send failed');
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === 'function') {
          scope.dispose();
        }
      }
    });

    socket.on('lobby:join', async ({ matchId }, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const matchesService = scope.resolve('matchesService');
        await matchesService.joinLobby(matchId, socket);
        callback?.({ ok: true });
      } catch (error) {
        logger.warn({ err: error }, 'Lobby join failed');
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === 'function') {
          scope.dispose();
        }
      }
    });

    socket.on('lobby:ready', async ({ matchId, ready }, callback) => {
      const scope = container.createScope();
      try {
        const matchesService = scope.resolve('matchesService');
        await matchesService.setReady(socket.data.userId, matchId, !!ready);
        callback?.({ ok: true });
      } catch (error) {
        logger.warn({ err: error }, 'Set ready failed');
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === 'function') {
          scope.dispose();
        }
      }
    });

    socket.on('caro:move', async ({ matchId, moves, difficulty }, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const matchesService = scope.resolve('matchesService');
        const caroService = scope.resolve('caroService');
        const match = await matchesService.getMatch(matchId);
        const participant = match.participants.find((p) => p.userId === socket.data.userId);
        if (!participant) {
          throw new Error('Not a participant of this match');
        }

        socket.join(`match:${matchId}`);

        const result = caroService.processMove({ gameId: matchId, moves: moves || [], difficulty: difficulty || 'MEDIUM' });

        const boardDelta = [];
        if (Array.isArray(moves) && moves.length > 0) {
          const lastHumanMove = moves[moves.length - 1];
          boardDelta.push({ ...lastHumanMove, p: 'HUMAN' });
        }
        if (result.aiMove) {
          boardDelta.push({ ...result.aiMove, p: 'AI' });
        }

        const payload = {
          matchId,
          boardDelta,
          nextTurn: result.status === 'ONGOING' ? 'HUMAN' : null,
          status: result.status
        };

        namespace.to(`match:${matchId}`).emit('caro:state', payload);
        callback?.({ ok: true, aiMove: result.aiMove, status: result.status });
      } catch (error) {
        logger.warn({ err: error }, 'Caro move failed');
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === 'function') {
          scope.dispose();
        }
      }
    });

    socket.on('race:progress', async ({ matchId, timeMs, mistakes }, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const matchesService = scope.resolve('matchesService');
        const match = await matchesService.getMatch(matchId);
        const participant = match.participants.find((p) => p.userId === socket.data.userId);
        if (!participant) {
          throw new Error('Not a participant of this match');
        }

        socket.join(`match:${matchId}`);

        namespace.to(`match:${matchId}`).emit('race:update', {
          matchId,
          userId: socket.data.userId,
          timeMs,
          mistakes,
          status: 'PROGRESS'
        });

        callback?.({ ok: true });
      } catch (error) {
        logger.warn({ err: error }, 'Race progress failed');
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === 'function') {
          scope.dispose();
        }
      }
    });

    socket.on('race:submit', async ({ matchId, payload }, callback) => {
      const scope = container.createScope();
      scope.register({ socket: asValue(socket) });
      try {
        const matchesService = scope.resolve('matchesService');
        const match = await matchesService.getMatch(matchId);
        const participant = match.participants.find((p) => p.userId === socket.data.userId);
        if (!participant) {
          throw new Error('Not a participant of this match');
        }
        if (match.status === MatchStatus.FINISHED) {
          throw new Error('Match already finished');
        }

        socket.join(`match:${matchId}`);

        const gameType = match.gameType;
        let points = 0;
        let durationMs = payload?.durationMs;
        let mistakes = payload?.mistakes ?? 0;

        switch (gameType) {
          case 'SUDOKU': {
            const sudokuService = scope.resolve('sudokuService');
            const result = await sudokuService.submitSolution(socket.data.userId, payload);
            if (!result.valid) {
              throw new Error('Invalid solution');
            }
            points = result.points;
            durationMs = payload.durationMs;
            mistakes = payload.mistakes;
            break;
          }
          case 'PUZZLE': {
            const puzzleService = scope.resolve('puzzleService');
            const result = await puzzleService.submit(socket.data.userId, payload);
            points = result.points;
            durationMs = payload.durationMs;
            mistakes = payload.mistakes;
            break;
          }
          case 'RUBIK': {
            const scoresService = scope.resolve('scoresService');
            const score = await scoresService.createScore(
              socket.data.userId,
              {
                gameType: 'RUBIK',
                difficulty: payload.difficulty || 'MEDIUM',
                durationMs: payload.durationMs,
                mistakes: payload.mistakes || 0,
                meta: {
                  hintsUsed: payload.hintsUsed || 0,
                  scramble: payload.scramble || null
                }
              },
              `race:rubik:${matchId}:${socket.data.userId}`
            );
            points = score.points;
            durationMs = payload.durationMs;
            mistakes = payload.mistakes || 0;
            break;
          }
          default:
            throw new Error('Unsupported race game');
        }

        namespace.to(`match:${matchId}`).emit('race:update', {
          matchId,
          userId: socket.data.userId,
          status: 'FINISHED',
          points,
          durationMs,
          mistakes
        });

        await matchesService.finishMatch(matchId, {
          winnerUserId: socket.data.userId,
          result: 'completed'
        });

        callback?.({ ok: true, points });
      } catch (error) {
        logger.warn({ err: error }, 'Race submit failed');
        callback?.({ ok: false, error: error.message });
      } finally {
        if (typeof scope.dispose === 'function') {
          scope.dispose();
        }
      }
    });

    socket.on('disconnect', (reason) => {
      metrics.wsConnectionsGauge.dec();
      logger.info({ socketId: socket.id, reason }, 'WebSocket disconnected');
    });
  });

  container.register({
    io: asValue(namespace)
  });

  return namespace;
}
