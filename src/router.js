import { Router } from "express";
import { createAuthRouter } from "./auth/auth.routes.js";
import { createUsersRouter } from "./users/users.routes.js";
import { createScoresRouter } from "./scores/scores.routes.js";
import { createLeaderboardRouter } from "./leaderboard/leaderboard.routes.js";
import { createSudokuRouter } from "./games/sudoku/sudoku.routes.js";
import { createCaroRouter } from "./games/caro/caro.routes.js";
import { createPuzzleRouter } from "./games/puzzle/puzzle.routes.js";
import { createRubikRouter } from "./games/rubik/rubik.routes.js";
import { createFriendsRouter } from "./friends/friends.routes.js";
import { createChatRouter } from "./chat/chat.routes.js";
import { createInvitesRouter } from "./invites/invites.routes.js";
import { createMatchesRouter } from "./matches/matches.routes.js";
import { createStatsRouter } from "./stats/stats.routes.js";

export function createRouter(container) {
  const router = Router();

  router.use("/auth", createAuthRouter());
  router.use(createStatsRouter());
  router.use(createScoresRouter());
  router.use(createLeaderboardRouter());
  router.use(createSudokuRouter());
  router.use(createCaroRouter());
  router.use(createPuzzleRouter());
  router.use(createRubikRouter(container));
  router.use(createFriendsRouter());
  router.use('/chat', createChatRouter());
  router.use(createInvitesRouter());
  router.use(createMatchesRouter());
  router.use(createUsersRouter());

  return router;
}
