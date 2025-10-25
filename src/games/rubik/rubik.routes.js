import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { RubikController, createRubikRateLimiter } from './rubik.controller.js';
import { authenticate } from '../../auth/auth.middleware.js';

export function createRubikRouter(container) {
  const router = Router();
  const api = makeInvoker(RubikController);

  const config = container.resolve('config');
  const limiter = createRubikRateLimiter(config);

  router.post('/rubik/solve', authenticate(), limiter, api('solve'));
  router.post('/rubik/calibrate', authenticate(), limiter, api('calibrate'));
  router.get('/rubik/palette', authenticate(), limiter, api('getPalette'));
  router.put('/rubik/palette', authenticate(), limiter, api('savePalette'));
  router.delete('/rubik/palette', authenticate(), limiter, api('clearPalette'));

  return router;
}
