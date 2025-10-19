import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { ScoresController } from './scores.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

export function createScoresRouter() {
  const router = Router();
  const api = makeInvoker(ScoresController);

  /**
   * @openapi
   * /scores:
   *   post:
   *     tags: [Scores]
   *     security:
   *       - bearerAuth: []
   *     summary: Create a score entry (server-side calculated)
   */
  router.post('/scores', authenticate(), api('create'));

  /**
   * @openapi
   * /scores/me:
   *   get:
   *     tags: [Scores]
   *     security:
   *       - bearerAuth: []
   *     summary: List current user scores
   */
  router.get('/scores/me', authenticate(), api('listMine'));

  return router;
}

