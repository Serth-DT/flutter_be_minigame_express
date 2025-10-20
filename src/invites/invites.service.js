import { InviteStatus, FriendStatus } from "@prisma/client";
import { v4 as uuid } from "uuid";
import { createError } from "../common/errors/http-error.js";

export class InvitesService {
  constructor({
    prisma,
    config,
    friendsService,
    matchesService,
    io,
    metrics,
    logger,
  }) {
    this.prisma = prisma;
    this.config = config;
    this.friendsService = friendsService;
    this.matchesService = matchesService;
    this.io = io;
    this.metrics = metrics;
    this.logger = logger;
  }

  async createInvite(userId, payload) {
    this.logger.info({ userId, toUserId: payload.toUserId, gameType: payload.gameType }, "Creating invite");

    if (payload.toUserId) {
      if (payload.toUserId === userId) {
        throw createError.badRequest("Cannot invite yourself");
      }

      // Đảm bảo friendship tồn tại trước khi tạo invite
      await this.ensureFriendAccepted(userId, payload.toUserId);

      // Kiểm tra xem đã có invite pending giữa 2 user chưa
      const existingInvite = await this.prisma.invite.findFirst({
        where: {
          OR: [
            { fromUserId: userId, toUserId: payload.toUserId },
            { fromUserId: payload.toUserId, toUserId: userId }
          ],
          status: InviteStatus.PENDING,
          gameType: payload.gameType,
        }
      });

      if (existingInvite) {
        throw createError.badRequest("Pending invite already exists between these users");
      }
    }

    const ttl = payload.ttlMinutes || this.config.invites.defaultTtlMinutes;
    const expiresAt = new Date(Date.now() + ttl * 60 * 1000);
    const code = uuid().split("-")[0].toUpperCase();

    const invite = await this.prisma.invite.create({
      data: {
        code,
        fromUserId: userId,
        toUserId: payload.toUserId || null,
        gameType: payload.gameType,
        payload: payload.payload || {},
        status: InviteStatus.PENDING,
        expiresAt,
      },
      include: {
        from: true,
        to: true,
        match: true,
      },
    });

    if (this.metrics?.invitesCreatedCounter) {
      this.metrics.invitesCreatedCounter.inc({ gameType: payload.gameType });
    }

    if (invite.toUserId) {
      await this.emitToUser(
        invite.toUserId,
        "invite:new",
        this.serializeInvite(invite),
      );
    }

    return this.serializeInvite(invite);
  }

  async acceptInvite(userId, code) {
    const invite = await this.getActiveInvite(code);
    if (invite.fromUserId === userId) {
      throw createError.badRequest("Host cannot accept own invite");
    }
    if (invite.toUserId && invite.toUserId !== userId) {
      throw createError.forbidden("Invite not addressed to user");
    }

    const updated = await this.prisma.invite.update({
      where: { id: invite.id },
      data: {
        status: InviteStatus.ACCEPTED,
        toUserId: invite.toUserId || userId,
        updatedAt: new Date(),
      },
    });

    const match = await this.matchesService.createFromInvite(updated, userId);

    if (this.metrics?.invitesAcceptedCounter) {
      this.metrics.invitesAcceptedCounter.inc({ gameType: invite.gameType });
    }

    await this.emitInviteUpdate(updated.id);

    return match;
  }

  async declineInvite(userId, code) {
    const invite = await this.getActiveInvite(code);
    if (invite.toUserId && invite.toUserId !== userId) {
      throw createError.forbidden("Invite not addressed to user");
    }

    await this.prisma.invite.update({
      where: { id: invite.id },
      data: {
        status: InviteStatus.DECLINED,
        updatedAt: new Date(),
      },
    });

    await this.emitInviteUpdate(invite.id);
  }

  async cancelInvite(userId, code) {
    const invite = await this.prisma.invite.findUnique({ where: { code } });
    if (!invite) throw createError.notFound("Invite not found");
    if (invite.fromUserId !== userId) {
      throw createError.forbidden("Only host can cancel invite");
    }
    if (invite.status !== InviteStatus.PENDING) {
      throw createError.badRequest("Invite already handled");
    }

    await this.prisma.invite.update({
      where: { id: invite.id },
      data: {
        status: InviteStatus.CANCELED,
        updatedAt: new Date(),
      },
    });

    await this.emitInviteUpdate(invite.id);
  }

  async listInvites(userId, status) {
    await this.expireInvites();

    const invites = await this.prisma.invite.findMany({
      where: {
        OR: [{ fromUserId: userId }, { toUserId: userId }],
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        from: true,
        to: true,
        match: true,
      },
    });

    return invites.map((invite) => this.serializeInvite(invite));
  }

  async getActiveInvite(code) {
    const invite = await this.prisma.invite.findUnique({
      where: { code },
      include: {
        from: true,
        to: true,
        match: true,
      },
    });
    if (!invite) {
      throw createError.notFound("Invite not found");
    }
    if (invite.status !== InviteStatus.PENDING) {
      throw createError.badRequest("Invite no longer available");
    }
    if (invite.expiresAt < new Date()) {
      await this.prisma.invite.update({
        where: { id: invite.id },
        data: { status: InviteStatus.EXPIRED },
      });
      throw createError.badRequest("Invite expired");
    }
    return invite;
  }

  async ensureFriendAccepted(userId, otherUserId) {
    const record = await this.prisma.friend.findFirst({
      where: {
        status: FriendStatus.ACCEPTED,
        OR: [
          { aId: userId, bId: otherUserId },
          { aId: otherUserId, bId: userId },
        ],
      },
    });
    if (!record) {
      throw createError.forbidden("Direct invite requires friendship");
    }
  }

  async emitInviteUpdate(inviteId) {
    const invite = await this.prisma.invite.findUnique({
      where: { id: inviteId },
      include: {
        from: true,
        to: true,
        match: true,
      },
    });
    if (!invite) return;
    const payload = this.serializeInvite(invite);
    await this.emitToUser(invite.fromUserId, "invite:update", payload);
    if (invite.toUserId) {
      await this.emitToUser(invite.toUserId, "invite:update", payload);
    }
  }

  async emitToUser(userId, event, payload) {
    if (!this.io) return;
    this.io.to(`user:${userId}`).emit(event, payload);
  }

  serializeInvite(invite) {
    return {
      id: invite.id,
      code: invite.code,
      fromUserId: invite.fromUserId,
      toUserId: invite.toUserId,
      gameType: invite.gameType,
      payload: invite.payload,
      status: invite.status,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
      updatedAt: invite.updatedAt,
      matchId: invite.match?.id || null,
      matchStatus: invite.match?.status || null,
    };
  }

  async expireInvites() {
    await this.prisma.invite.updateMany({
      where: {
        status: InviteStatus.PENDING,
        expiresAt: { lt: new Date() },
      },
      data: {
        status: InviteStatus.EXPIRED,
      },
    });
  }
}
