import { Router } from 'express';
import { makeInvoker } from 'awilix-express';
import { SudokuController } from './sudoku.controller.js';
import { authenticate } from '../../auth/auth.middleware.js';

export function createSudokuRouter() {
  const router = Router();
  const api = makeInvoker(SudokuController);

  /**
   * @openapi
   * /sudoku/start:
   *   post:
   *     tags: [Sudoku]
   *     security:
   *       - bearerAuth: []
   *     summary: Start a sudoku puzzle
   */
  router.post('/sudoku/start', authenticate(), api('start'));

  /**
   * @openapi
   * /sudoku/submit:
   *   post:
   *     tags: [Sudoku]
   *     security:
   *       - bearerAuth: []
   *     summary: Submit sudoku solution
   */
  router.post('/sudoku/submit', authenticate(), api('submit'));

  return router;
}

