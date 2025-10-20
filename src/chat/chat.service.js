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
        status: {
          in: [FriendStatus.ACCEPTED, FriendStatus.PENDING]
        },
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

    try {
      // Emit tới người nhận ngay lập tức
      await this.emitToUser(payload.userId, 'chat:message', message);
      this.logger.info({ messageId: message.id, from: userId, to: payload.userId }, 'Message sent and emitted successfully');
    } catch (emitError) {
      this.logger.warn({ messageId: message.id, error: emitError }, 'Message saved but failed to emit');
      // Message vẫn được lưu vào database, chỉ có vấn đề với real-time notification
    }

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
    this.logger.info({ userId, event, hasIo: !!this.io }, 'emitToUser called');
    
    if (!this.io) {
      this.logger.warn({ userId, event }, 'Socket.IO not available for emit');
      return;
    }

    try {
      const targetRoom = `user:${userId}`;
      this.logger.info({ userId, event, room: targetRoom, payload }, 'Emitting message to room');
      this.io.to(targetRoom).emit(event, payload);
      this.logger.info({ userId, event, room: targetRoom }, 'Message emitted successfully');
    } catch (error) {
      this.logger.error({ userId, event, error }, 'Failed to emit message');
      throw error;
    }
  }
}
