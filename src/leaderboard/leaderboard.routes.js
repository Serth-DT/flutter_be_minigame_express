import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { LeaderboardController } from './leaderboard.controller.js';

export function createLeaderboardRouter() {
  const router = Router();
  const api = makeInvoker(LeaderboardController);

  /**
   * @openapi
   * /leaderboard:
   *   get:
   *     tags: [Leaderboard]
   *     summary: Get leaderboard for a game and period
   */
  router.get('/leaderboard', api('getLeaderboard'));

  return router;
}

