import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';

export class TokenService {
  constructor({ config }) {
    this.config = config;
  }

  generateAccessToken(user) {
    const payload = {
      sub: user.id,
      email: user.email,
      displayName: user.displayName,
      tokenType: 'access'
    };

    return jwt.sign(payload, this.config.jwt.accessSecret, {
      expiresIn: this.config.jwt.accessTtl
    });
  }

  generateRefreshToken(user) {
    const payload = {
      sub: user.id,
      tokenType: 'refresh',
      jti: randomUUID()
    };

    const token = jwt.sign(payload, this.config.jwt.refreshSecret, {
      expiresIn: this.config.jwt.refreshTtl
    });

    const expiresAt = new Date(Date.now() + this.config.jwt.refreshTtlMs);

    return { token, payload, expiresAt };
  }

  verifyAccessToken(token) {
    return jwt.verify(token, this.config.jwt.accessSecret);
  }

  verifyRefreshToken(token) {
    return jwt.verify(token, this.config.jwt.refreshSecret);
  }
}

