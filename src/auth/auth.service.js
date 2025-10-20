import bcrypt from 'bcrypt';
import { hashToken } from '../common/utils/hash-token.js';
import { createError } from '../common/errors/http-error.js';

export class AuthService {
  constructor({ prisma, tokenService, config, logger }) {
    this.prisma = prisma;
    this.tokenService = tokenService;
    this.config = config;
    this.logger = logger;
  }

  async register(payload) {
    const email = payload.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email }
    });

    if (existing) {
      throw createError.conflict('Email already registered');
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName: payload.displayName
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        createdAt: true
      }
    });

    return user;
  }

  async validateUser(email, password) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (!user) {
      throw createError.unauthorized('Invalid credentials');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw createError.unauthorized('Invalid credentials');
    }

    return user;
  }

  async createSession(user, prismaClient = this.prisma) {
    const accessToken = this.tokenService.generateAccessToken(user);
    const { token: refreshToken, expiresAt } = this.tokenService.generateRefreshToken(user);
    const tokenHash = hashToken(refreshToken);

    await prismaClient.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt
      }
    });

    return { accessToken, refreshToken };
  }

  async login(payload) {
    const email = payload.email.trim().toLowerCase();
    const user = await this.validateUser(email, payload.password);
    const tokens = await this.createSession(user);

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName
      },
      tokens
    };
  }

  async rotateRefreshToken(oldToken) {
    const decoded = this.tokenService.verifyRefreshToken(oldToken);
    if (decoded.tokenType !== 'refresh') {
      throw createError.unauthorized('Invalid refresh token');
    }

    const tokenHash = hashToken(oldToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash }
    });

    if (!stored) {
      throw createError.unauthorized('Refresh token revoked');
    }

    if (stored.revokedAt || stored.expiresAt < new Date()) {
      throw createError.unauthorized('Refresh token expired or revoked');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: stored.userId }
    });

    if (!user) {
      throw createError.unauthorized('User not found');
    }

    const { tokens } = await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { tokenHash },
        data: { revokedAt: new Date() }
      });

      const newTokens = await this.createSession(user, tx);

      return { tokens: newTokens };
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName
      },
      tokens
    };
  }

  async logout(refreshToken) {
    try {
      const decoded = this.tokenService.verifyRefreshToken(refreshToken);
      if (decoded.tokenType !== 'refresh') {
        throw new Error('Invalid token type');
      }
      const tokenHash = hashToken(refreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    } catch (error) {
      this.logger.warn({ err: error }, 'Failed to revoke refresh token');
    }
  }

  async getProfile(userId) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        createdAt: true
      }
    });

    if (!user) {
      throw createError.notFound('User not found');
    }

    return user;
  }
}
