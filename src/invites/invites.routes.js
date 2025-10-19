import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { InvitesController } from './invites.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

export function createInvitesRouter() {
  const router = Router();
  const api = makeInvoker(InvitesController);

  router.post('/invites', authenticate(), api('create'));
  router.get('/invites/me', authenticate(), api('listMine'));
  router.post('/invites/:code/accept', authenticate(), api('accept'));
  router.post('/invites/:code/decline', authenticate(), api('decline'));
  router.post('/invites/:code/cancel', authenticate(), api('cancel'));

  return router;
}

