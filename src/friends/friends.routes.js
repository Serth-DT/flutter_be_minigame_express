import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { FriendsController } from './friends.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

export function createFriendsRouter() {
  const router = Router();
  const api = makeInvoker(FriendsController);

  router.post('/friends/request', authenticate(), api('request'));
  router.post('/friends/accept', authenticate(), api('accept'));
  router.get('/friends/search', authenticate(), api('search'));
  router.get('/friends', authenticate(), api('list'));
  router.delete('/friends/:friendId', authenticate(), api('remove'));

  return router;
}
