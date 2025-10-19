import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { UsersController } from './users.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

export function createUsersRouter() {
  const router = Router();
  const api = makeInvoker(UsersController);

  /**
   * @openapi
   * /me:
   *   get:
   *     tags: [Users]
   *     summary: Current user profile
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Current user
   */
  router.get('/me', authenticate(), api('me'));

  return router;
}

