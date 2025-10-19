import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { ChatController } from './chat.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

export function createChatRouter() {
  const router = Router();
  const api = makeInvoker(ChatController);

  router.post('/messages', authenticate(), api('send'));
  router.get('/messages', authenticate(), api('list'));

  return router;
}

