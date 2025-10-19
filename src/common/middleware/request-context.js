import { randomUUID } from 'crypto';

export function requestContext() {
  return (req, res, next) => {
    const requestId = req.headers['x-request-id'] || randomUUID();

    req.context = {
      requestId,
      userId: null,
      matchId: null
    };

    res.locals.requestId = requestId;
    res.setHeader('x-request-id', requestId);

    if (req.log && typeof req.log.child === 'function') {
      req.log = req.log.child({ requestId });
    }

    next();
  };
}

