import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { MatchesController } from './matches.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

export function createMatchesRouter() {
  const router = Router();
  const api = makeInvoker(MatchesController);

  router.get('/matches/:id', authenticate(), api('getMatch'));
  router.post('/matches/:id/ready', authenticate(), api('setReady'));
  router.post('/matches/:id/cancel', authenticate(), api('cancel'));

  return router;
}

