import { v4 as uuid } from 'uuid';
import { createEmptyBoard, checkWin, chooseMove, boardFull, getBoardSize } from './caro.engine.js';
import { createError } from '../../common/errors/http-error.js';

export class CaroService {
  constructor() {
    this.boardSize = getBoardSize();
  }

  newGame() {
    return {
      gameId: uuid(),
      boardSize: this.boardSize
    };
  }

  processMove(payload) {
    if (!Array.isArray(payload.moves)) {
      throw createError.badRequest('Moves must be an array');
    }

    const board = createEmptyBoard();
    const seen = new Set();

    for (const move of payload.moves) {
      this.validateMove(move);
      const key = `${move.x}:${move.y}`;
      if (seen.has(key)) {
        throw createError.badRequest('Duplicate moves detected');
      }
      seen.add(key);
      board[move.x][move.y] = move.p;
    }

    const humanCount = payload.moves.filter((move) => move.p === 'HUMAN').length;
    const aiCount = payload.moves.filter((move) => move.p === 'AI').length;
    if (humanCount !== aiCount + 1) {
      throw createError.badRequest('It must be human\'s turn');
    }

    const lastHumanMove = [...payload.moves].reverse().find((move) => move.p === 'HUMAN');
    const humanWin = lastHumanMove && checkWin(board, lastHumanMove.x, lastHumanMove.y, 'HUMAN');
    if (humanWin) {
      return {
        aiMove: null,
        status: 'HUMAN_WIN'
      };
    }

    if (boardFull(board)) {
      return {
        aiMove: null,
        status: 'DRAW'
      };
    }

    const difficulty = payload.difficulty || 'EASY';
    const aiMove = chooseMove(board, difficulty);
    board[aiMove.x][aiMove.y] = 'AI';

    const aiWin = checkWin(board, aiMove.x, aiMove.y, 'AI');
    const status = aiWin ? 'AI_WIN' : boardFull(board) ? 'DRAW' : 'ONGOING';

    return {
      aiMove,
      status
    };
  }

  validateMove(move) {
    if (typeof move.x !== 'number' || typeof move.y !== 'number') {
      throw createError.badRequest('Move coordinates must be numeric');
    }
    if (move.x < 0 || move.x >= this.boardSize || move.y < 0 || move.y >= this.boardSize) {
      throw createError.badRequest('Move out of bounds');
    }
    if (move.p !== 'HUMAN' && move.p !== 'AI') {
      throw createError.badRequest('Invalid player marker');
    }
  }
}
