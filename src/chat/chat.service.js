import { FriendStatus } from '@prisma/client';
import { createError } from '../common/errors/http-error.js';

export class ChatService {
  constructor({ prisma, io, logger }) {
    this.prisma = prisma;
    this.io = io;
    this.logger = logger;
  }

  async ensureFriendship(userId, otherUserId) {
    const friend = await this.prisma.friend.findFirst({
      where: {
        status: FriendStatus.ACCEPTED,
        OR: [
          { aId: userId, bId: otherUserId },
          { aId: otherUserId, bId: userId }
        ]
      }
    });

    if (!friend) {
      throw createError.forbidden('Messaging allowed only between friends');
    }
  }

  async sendMessage(userId, payload) {
    if (!payload.content.trim()) {
      throw createError.badRequest('Message cannot be empty');
    }

    await this.ensureFriendship(userId, payload.userId);

    const message = await this.prisma.message.create({
      data: {
        fromId: userId,
        toId: payload.userId,
        content: payload.content
      },
      select: {
        id: true,
        fromId: true,
        toId: true,
        content: true,
        createdAt: true
      }
    });

    await this.emitToUser(payload.userId, 'chat:message', message);

    return message;
  }

  async listMessages(userId, otherUserId, options) {
    await this.ensureFriendship(userId, otherUserId);

    const limit = Math.min(50, Math.max(1, options.limit || 20));
    const params = {
      where: {
        OR: [
          { fromId: userId, toId: otherUserId },
          { fromId: otherUserId, toId: userId }
        ]
      },
      orderBy: { createdAt: 'desc' },
      take: limit + 1
    };

    if (options.cursor) {
      params.cursor = { id: options.cursor };
      params.skip = 1;
    }

    const messages = await this.prisma.message.findMany(params);

    const hasNext = messages.length > limit;
    if (hasNext) messages.pop();

    const nextCursor = hasNext ? messages[messages.length - 1].id : null;
    const items = messages.reverse();

    await this.prisma.message.updateMany({
      where: {
        fromId: otherUserId,
        toId: userId,
        seenAt: null
      },
      data: {
        seenAt: new Date()
      }
    });

    return {
      data: items,
      nextCursor
    };
  }

  async emitToUser(userId, event, payload) {
    if (!this.io) return;
    this.io.to(`user:${userId}`).emit(event, payload);
  }
}
