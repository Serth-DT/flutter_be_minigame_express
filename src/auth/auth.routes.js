import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { AuthController } from './auth.controller.js';

export function createAuthRouter() {
  const router = Router();
  const api = makeInvoker(AuthController);

  /**
   * @openapi
   * /auth/register:
   *   post:
   *     tags: [Auth]
   *     summary: Register a new user
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [email, password, displayName]
   *             properties:
   *               email:
   *                 type: string
   *                 format: email
   *               password:
   *                 type: string
   *                 minLength: 8
   *               displayName:
   *                 type: string
   *     responses:
   *       201:
   *         description: Created
   */
  router.post('/register', api('register'));

  /**
   * @openapi
   * /auth/login:
   *   post:
   *     tags: [Auth]
   *     summary: Login
   *     responses:
   *       200:
   *         description: Tokens returned
   */
  router.post('/login', api('login'));

  /**
   * @openapi
   * /auth/refresh:
   *   post:
   *     tags: [Auth]
   *     summary: Rotate refresh token
   */
  router.post('/refresh', api('refresh'));

  /**
   * @openapi
   * /auth/logout:
   *   post:
   *     tags: [Auth]
   *     summary: Logout and revoke refresh token
   */
  router.post('/logout', api('logout'));

  return router;
}
