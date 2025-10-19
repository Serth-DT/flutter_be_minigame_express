import { Router } from "express";
import { makeInvoker } from "awilix-express";
import { StatsController } from "./stats.controller.js";
import { authenticate } from "../auth/auth.middleware.js";

export function createStatsRouter() {
  const router = Router();
  const api = makeInvoker(StatsController);

  /**
   * @openapi
   * /stats/events:
   *   post:
   *     tags: [Stats]
   *     security:
   *       - bearerAuth: []
   *     summary: Record a game stats event
   */
  router.post("/stats/events", authenticate(), api("recordEvent"));

  /**
   * @openapi
   * /stats/summary:
   *   get:
   *     tags: [Stats]
   *     security:
   *       - bearerAuth: []
   *     summary: Get aggregated stats summary for current user
   */
  router.get("/stats/summary", authenticate(), api("summary"));

  return router;
}
