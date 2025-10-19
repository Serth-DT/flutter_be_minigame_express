import { createError } from '../common/errors/http-error.js';

export function authenticate() {
  return (req, res, next) => {
    try {
      const header = req.headers.authorization;
      if (!header) {
        throw createError.unauthorized('Authorization header missing');
      }

      const match = /^Bearer\s+(.+)$/i.exec(header);
      if (!match) {
        throw createError.unauthorized('Invalid authorization header');
      }

      const token = match[1];
      const tokenService = req.scope.resolve('tokenService');
      const payload = tokenService.verifyAccessToken(token);

      if (payload.tokenType !== 'access') {
        throw createError.unauthorized('Invalid token type');
      }

      req.user = {
        id: payload.sub,
        email: payload.email,
        displayName: payload.displayName,
        tokenPayload: payload
      };

      if (req.context) {
        req.context.userId = payload.sub;
      }

      next();
    } catch (error) {
      if (error instanceof Error && error.statusCode) {
        next(error);
        return;
      }
      next(createError.unauthorized('Invalid or expired token'));
    }
  };
}
