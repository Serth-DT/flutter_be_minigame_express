import { FriendStatus } from '@prisma/client';
import { createError } from '../common/errors/http-error.js';

export class FriendsService {
  constructor({ prisma, presenceService }) {
    this.prisma = prisma;
    this.presenceService = presenceService;
  }

  serializeFriendship(friend, currentUserId) {
    const otherUser = friend.aId === currentUserId ? friend.b : friend.a;
    const status =
      friend.status === FriendStatus.ACCEPTED
        ? 'friend'
        : friend.aId === currentUserId
          ? 'outgoing'
          : 'incoming';

    return {
      id: friend.id,
      status,
      requestedBy: friend.aId,
      createdAt: friend.createdAt,
      user: {
        id: otherUser.id,
        email: otherUser.email,
        displayName: otherUser.displayName
      },
      avatarSeed: otherUser.id,
      isOnline: this.presenceService?.isOnline(otherUser.id) ?? false,
      lastPlayedGame: null
    };
  }

  async requestFriend(requesterId, payload) {
    const candidateUserId = payload.userId?.trim();
    const candidateEmail = payload.email
      ? payload.email.trim().toLowerCase()
      : undefined;

    let target = null;

    if (candidateUserId) {
      if (requesterId === candidateUserId) {
        throw createError.badRequest('Cannot befriend yourself');
      }
      target = await this.prisma.user.findUnique({ where: { id: candidateUserId } });
    }

    if (!target && candidateEmail) {
      target = await this.prisma.user.findFirst({
        where: {
          email: {
            equals: candidateEmail
          }
        }
      });
      if (target && target.id === requesterId) {
        throw createError.badRequest('Cannot befriend yourself');
      }
    }

    if (!target) {
      throw createError.notFound('User not found');
    }

    const targetUserId = target.id;

    const existing = await this.prisma.friend.findFirst({
      where: {
        OR: [
          { aId: requesterId, bId: targetUserId },
          { aId: targetUserId, bId: requesterId }
        ]
      }
    });

    if (existing) {
      if (existing.status === FriendStatus.ACCEPTED) {
        throw createError.conflict('Already friends');
      }
      if (existing.aId === requesterId) {
        throw createError.conflict('Friend request already sent');
      }
      // If target already sent request, accept automatically
      const updated = await this.prisma.friend.update({
        where: { id: existing.id },
        data: { status: FriendStatus.ACCEPTED },
        include: {
          a: {
            select: { id: true, email: true, displayName: true }
          },
          b: {
            select: { id: true, email: true, displayName: true }
          }
        }
      });
      return this.serializeFriendship(updated, requesterId);
    }

    const friend = await this.prisma.friend.create({
      data: {
        aId: requesterId,
        bId: targetUserId,
        status: FriendStatus.PENDING
      },
      include: {
        a: {
          select: { id: true, email: true, displayName: true }
        },
        b: {
          select: { id: true, email: true, displayName: true }
        }
      }
    });

    return this.serializeFriendship(friend, requesterId);
  }

  async acceptFriend(userId, friendId) {
    const friend = await this.prisma.friend.findUnique({ where: { id: friendId } });
    if (!friend) {
      throw createError.notFound('Friend request not found');
    }
    if (friend.bId !== userId) {
      throw createError.forbidden('Cannot accept this request');
    }
    if (friend.status !== FriendStatus.PENDING) {
      throw createError.badRequest('Request already handled');
    }

    const updated = await this.prisma.friend.update({
      where: { id: friendId },
      data: { status: FriendStatus.ACCEPTED },
      include: {
        a: {
          select: { id: true, email: true, displayName: true }
        },
        b: {
          select: { id: true, email: true, displayName: true }
        }
      }
    });

    return this.serializeFriendship(updated, userId);
  }

  async listFriends(userId) {
    const friends = await this.prisma.friend.findMany({
      where: {
        OR: [
          { aId: userId },
          { bId: userId }
        ]
      },
      include: {
        a: {
          select: { id: true, email: true, displayName: true }
        },
        b: {
          select: { id: true, email: true, displayName: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return friends.map((friend) => this.serializeFriendship(friend, userId));
  }

  async getFriendUserIds(userId) {
    const results = await this.prisma.friend.findMany({
      where: {
        status: {
          in: [FriendStatus.ACCEPTED, FriendStatus.PENDING]
        },
        OR: [
          { aId: userId },
          { bId: userId }
        ]
      },
      select: {
        aId: true,
        bId: true
      }
    });

    const set = new Set();
    for (const record of results) {
      set.add(record.aId === userId ? record.bId : record.aId);
    }
    return Array.from(set);
  }

  async removeFriend(userId, friendId) {
    const friend = await this.prisma.friend.findUnique({ where: { id: friendId } });
    if (!friend) {
      throw createError.notFound('Friend record not found');
    }
    if (friend.aId !== userId && friend.bId !== userId) {
      throw createError.forbidden('Cannot modify this friendship');
    }

    await this.prisma.friend.delete({ where: { id: friendId } });
  }

  async searchFriends(userId, query, limit = 10) {
    const normalized = query.trim();
    if (normalized.length < 1) {
      return [];
    }

    const take = Math.min(20, Math.max(1, limit));
    const candidates = await this.prisma.user.findMany({
      where: {
        id: { not: userId },
        OR: [
          { email: { contains: normalized, mode: 'insensitive' } },
          { displayName: { contains: normalized, mode: 'insensitive' } }
        ]
      },
      select: { id: true, email: true, displayName: true },
      take
    });

    if (!candidates.length) {
      return [];
    }

    const candidateIds = candidates.map((candidate) => candidate.id);
    const relations = await this.prisma.friend.findMany({
      where: {
        OR: [
          { aId: userId, bId: { in: candidateIds } },
          { aId: { in: candidateIds }, bId: userId }
        ]
      },
      include: {
        a: {
          select: { id: true, email: true, displayName: true }
        },
        b: {
          select: { id: true, email: true, displayName: true }
        }
      }
    });

    const relationMap = new Map();
    for (const relation of relations) {
      const otherUserId = relation.aId === userId ? relation.bId : relation.aId;
      relationMap.set(otherUserId, relation);
    }

    return candidates.map((candidate) => {
      const relation = relationMap.get(candidate.id);
      if (relation) {
        return this.serializeFriendship(relation, userId);
      }

      return {
        id: null,
        status: 'suggested',
        requestedBy: null,
        createdAt: null,
        user: {
          id: candidate.id,
          email: candidate.email,
          displayName: candidate.displayName
        },
        avatarSeed: candidate.id,
        isOnline: this.presenceService?.isOnline(candidate.id) ?? false,
        lastPlayedGame: null
      };
    });
  }
}
