import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { MatchesController } from './matches.controller.js';
import { authenticate } from '../auth/auth.middleware.js';

export function createMatchesRouter() {
  const router = Router();
  const api = makeInvoker(MatchesController);

  /**
   * @openapi
   * /matches/{id}:
   *   get:
   *     tags: [Matches]
   *     summary: Get match details
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Match details
   *       404:
   *         description: Match not found
   */
  router.get('/matches/:id', authenticate(), api('getMatch'));

  /**
   * @openapi
   * /matches/{id}/ready:
   *   post:
   *     tags: [Matches]
   *     summary: Toggle ready status in lobby
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               ready:
   *                 type: boolean
   *     responses:
   *       204:
   *         description: Ready status updated
   */
  router.post('/matches/:id/ready', authenticate(), api('setReady'));

  /**
   * @openapi
   * /matches/{id}/move:
   *   post:
   *     tags: [Matches]
   *     summary: Make a move in Caro game (HTTP polling alternative)
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - x
   *               - y
   *             properties:
   *               x:
   *                 type: integer
   *                 description: Row position (0-indexed)
   *               y:
   *                 type: integer
   *                 description: Column position (0-indexed)
   *     responses:
   *       204:
   *         description: Move recorded successfully
   *       400:
   *         description: Invalid move
   */
  router.post('/matches/:id/move', authenticate(), api('makeMove'));

  /**
   * @openapi
   * /matches/{id}/cancel:
   *   post:
   *     tags: [Matches]
   *     summary: Cancel a match
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     responses:
   *       204:
   *         description: Match cancelled
   */
  router.post('/matches/:id/cancel', authenticate(), api('cancel'));

  return router;
}

