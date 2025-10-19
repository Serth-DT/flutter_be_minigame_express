import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { PuzzleController } from './puzzle.controller.js';
import { authenticate } from '../../auth/auth.middleware.js';

export function createPuzzleRouter() {
  const router = Router();
  const api = makeInvoker(PuzzleController);

  router.post('/puzzle/start', authenticate(), api('start'));
  router.post('/puzzle/submit', authenticate(), api('submit'));

  return router;
}

