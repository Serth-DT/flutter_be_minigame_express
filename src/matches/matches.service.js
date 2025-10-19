import { MatchStatus, MatchRole } from '@prisma/client';
import { createError } from '../common/errors/http-error.js';

export class MatchesService {
  constructor({ prisma, io, metrics, logger, config }) {
    this.prisma = prisma;
    this.io = io;
    this.metrics = metrics;
    this.logger = logger;
    this.config = config;
  }

  async createFromInvite(invite, guestUserId) {
    const existing = await this.prisma.match.findUnique({ where: { inviteId: invite.id } });
    if (existing) {
      return this.getMatch(existing.id);
    }

    const maxConcurrent = this.config?.matches?.maxConcurrent;
    if (maxConcurrent && maxConcurrent > 0) {
      const statuses = [MatchStatus.LOBBY, MatchStatus.LIVE];
      const [hostActive, guestActive] = await Promise.all([
        this.prisma.match.count({
          where: {
            status: { in: statuses },
            participants: {
              some: { userId: invite.fromUserId }
            }
          }
        }),
        this.prisma.match.count({
          where: {
            status: { in: statuses },
            participants: {
              some: { userId: guestUserId }
            }
          }
        })
      ]);

      if (hostActive >= maxConcurrent) {
        throw createError.badRequest('Host has reached maximum concurrent matches');
      }
      if (guestActive >= maxConcurrent) {
        throw createError.badRequest('Guest has reached maximum concurrent matches');
      }
    }

    const match = await this.prisma.match.create({
      data: {
        gameType: invite.gameType,
        status: MatchStatus.LOBBY,
        inviteId: invite.id,
        seed: invite.payload?.seed ?? null,
        config: invite.payload || {},
        participants: {
          createMany: {
            data: [
              {
                userId: invite.fromUserId,
                role: MatchRole.HOST,
                ready: false
              },
              {
                userId: guestUserId,
                role: MatchRole.GUEST,
                ready: false
              }
            ]
          }
        }
      }
    });

    await this.emitMatchUpdate(match.id);

    return this.getMatch(match.id);
  }

  async getMatch(matchId) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        participants: {
          include: {
            user: true
          }
        },
        invite: true
      }
    });
    if (!match) {
      throw createError.notFound('Match not found');
    }
    return this.serializeMatch(match);
  }

  async setReady(userId, matchId, ready) {
    const participant = await this.prisma.matchParticipant.findUnique({
      where: {
        matchId_userId: {
          matchId,
          userId
        }
      },
      include: {
        match: true
      }
    });

    if (!participant) {
      throw createError.notFound('Participant not found');
    }
    if (participant.match.status !== MatchStatus.LOBBY) {
      throw createError.badRequest('Match already started or finished');
    }

    await this.prisma.matchParticipant.update({
      where: {
        matchId_userId: {
          matchId,
          userId
        }
      },
      data: { ready }
    });

    const readyParticipants = await this.prisma.matchParticipant.findMany({
      where: { matchId },
      select: { ready: true }
    });

    const allReady = readyParticipants.every((p) => p.ready);
    if (allReady) {
      const updatedMatch = await this.prisma.match.update({
        where: { id: matchId },
        data: {
          status: MatchStatus.LIVE,
          startedAt: new Date()
        }
      });
      if (this.metrics?.matchesStartedCounter) {
        this.metrics.matchesStartedCounter.inc({ gameType: updatedMatch.gameType });
      }
      await this.emitMatchEvent(matchId, 'match:start', {
        matchId,
        gameType: updatedMatch.gameType,
        seed: updatedMatch.seed,
        config: updatedMatch.config
      });
    }

    await this.emitMatchUpdate(matchId);
  }

  async cancelMatch(userId, matchId) {
    const match = await this.getMatch(matchId);
    const host = match.participants.find((p) => p.role === MatchRole.HOST);
    if (!host || host.userId !== userId) {
      throw createError.forbidden('Only the host can cancel match');
    }
    if (match.status !== MatchStatus.LOBBY) {
      throw createError.badRequest('Cannot cancel after start');
    }

    await this.prisma.match.update({
      where: { id: matchId },
      data: {
        status: MatchStatus.CANCELED
      }
    });

    if (this.metrics?.matchesFinishedCounter) {
      this.metrics.matchesFinishedCounter.inc({ gameType: match.gameType, result: 'canceled' });
    }

    await this.emitMatchEvent(matchId, 'match:finish', { matchId, reason: 'canceled' });
    await this.emitMatchUpdate(matchId);
  }

  async finishMatch(matchId, payload) {
    const match = await this.getMatch(matchId);
    if (match.status === MatchStatus.FINISHED) {
      return match;
    }

    const updated = await this.prisma.match.update({
      where: { id: matchId },
      data: {
        status: MatchStatus.FINISHED,
        finishedAt: new Date()
      }
    });

    if (this.metrics?.matchesFinishedCounter) {
      this.metrics.matchesFinishedCounter.inc({
        gameType: updated.gameType,
        result: payload?.result || 'completed'
      });
    }

    await this.emitMatchEvent(matchId, 'match:finish', {
      matchId,
      winnerUserId: payload?.winnerUserId || null,
      reason: payload?.reason || 'completed'
    });

    await this.emitMatchUpdate(matchId);

    return this.getMatch(matchId);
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
        ready: participant.ready
      })),
      config: state.config
    };
    this.io.to(`match:${matchId}`).emit('lobby:state', payload);
    this.io.to(`match:${matchId}`).emit('lobby:update', payload);
  }

  async emitMatchEvent(matchId, event, payload) {
    if (!this.io) return;
    this.io.to(`match:${matchId}`).emit(event, payload);
  }

  async joinLobby(matchId, socket) {
    const match = await this.getMatch(matchId);
    const isParticipant = match.participants.some((participant) => participant.userId === socket.data.userId);
    if (!isParticipant) {
      throw createError.forbidden('Not a participant of match');
    }
    socket.join(`match:${matchId}`);
    await this.emitMatchUpdate(matchId);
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
      participants: match.participants?.map((participant) => ({
        id: participant.id,
        userId: participant.userId,
        displayName: participant.user?.displayName,
        role: participant.role,
        ready: participant.ready,
        scoreId: participant.scoreId,
        joinedAt: participant.joinedAt
      })) || [],
      invite: match.invite
        ? {
            id: match.invite.id,
            code: match.invite.code,
            fromUserId: match.invite.fromUserId,
            toUserId: match.invite.toUserId,
            payload: match.invite.payload,
            status: match.invite.status,
            expiresAt: match.invite.expiresAt
          }
        : null
    };
  }
}
