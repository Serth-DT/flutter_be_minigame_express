import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { CaroController } from './caro.controller.js';
import { authenticate } from '../../auth/auth.middleware.js';

export function createCaroRouter() {
  const router = Router();
  const api = makeInvoker(CaroController);

  /**
   * @openapi
   * /caro/new:
   *   post:
   *     tags: [Caro]
   *     summary: Start a new Caro vs AI game
   */
  router.post('/caro/new', api('newGame'));

  /**
   * @openapi
   * /caro/move:
   *   post:
   *     tags: [Caro]
   *     security:
   *       - bearerAuth: []
   *     summary: Submit human move and receive AI move
   */
  router.post('/caro/move', authenticate(), api('move'));

  return router;
}

