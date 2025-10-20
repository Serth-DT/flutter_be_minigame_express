const BOARD_SIZE = 20;
const DIRECTIONS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
}

export function applyMoves(board, moves) {
  for (const move of moves) {
    board[move.x][move.y] = move.p;
  }
  return board;
}

export function inBounds(x, y) {
  return x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
}

export function checkWin(board, x, y, player) {
  for (const [dx, dy] of DIRECTIONS) {
    let count = 1;

    let nx = x + dx;
    let ny = y + dy;
    while (inBounds(nx, ny) && board[nx][ny] === player) {
      count += 1;
      nx += dx;
      ny += dy;
    }

    nx = x - dx;
    ny = y - dy;
    while (inBounds(nx, ny) && board[nx][ny] === player) {
      count += 1;
      nx -= dx;
      ny -= dy;
    }

    if (count >= 5) return true;
  }
  return false;
}

export function getWinningLine(board, x, y, player) {
  for (const [dx, dy] of DIRECTIONS) {
    const line = [{ x, y }];

    let nx = x + dx;
    let ny = y + dy;
    while (inBounds(nx, ny) && board[nx][ny] === player) {
      line.push({ x: nx, y: ny });
      nx += dx;
      ny += dy;
    }

    nx = x - dx;
    ny = y - dy;
    while (inBounds(nx, ny) && board[nx][ny] === player) {
      line.push({ x: nx, y: ny });
      nx -= dx;
      ny -= dy;
    }

    if (line.length >= 5) {
      return line;
    }
  }
  return [];
}

export function findWinningMove(board, player) {
  const moves = getCandidateMoves(board, 2);
  for (const move of moves) {
    board[move.x][move.y] = player;
    const isWinning = checkWin(board, move.x, move.y, player);
    board[move.x][move.y] = null;
    if (isWinning) return move;
  }
  return null;
}

export function getCandidateMoves(board, radius = 2) {
  const candidates = new Set();
  for (let x = 0; x < BOARD_SIZE; x += 1) {
    for (let y = 0; y < BOARD_SIZE; y += 1) {
      if (!board[x][y]) continue;
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dy = -radius; dy <= radius; dy += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (!inBounds(nx, ny) || board[nx][ny]) continue;
          candidates.add(`${nx}:${ny}`);
        }
      }
    }
  }
  if (candidates.size === 0) {
    const mid = Math.floor(BOARD_SIZE / 2);
    candidates.add(`${mid}:${mid}`);
  }
  return Array.from(candidates).map((item) => {
    const [x, y] = item.split(":").map(Number);
    return { x, y };
  });
}

function scoreLine(board, x, y, dx, dy, player) {
  let count = 0;
  let blocks = 0;
  let i = x;
  let j = y;

  while (inBounds(i, j) && board[i][j] === player) {
    count += 1;
    i += dx;
    j += dy;
  }
  if (!inBounds(i, j) || (board[i][j] && board[i][j] !== player)) blocks += 1;

  i = x - dx;
  j = y - dy;
  while (inBounds(i, j) && board[i][j] === player) {
    count += 1;
    i -= dx;
    j -= dy;
  }
  if (!inBounds(i, j) || (board[i][j] && board[i][j] !== player)) blocks += 1;

  if (count >= 5) return 10_000;
  if (count === 4 && blocks === 0) return 5000;
  if (count === 4 && blocks === 1) return 1000;
  if (count === 3 && blocks === 0) return 500;
  if (count === 3 && blocks === 1) return 100;
  if (count === 2 && blocks === 0) return 50;
  if (count === 2 && blocks === 1) return 10;
  return 1;
}

function evaluateMove(board, x, y, player) {
  let score = 0;
  for (const [dx, dy] of DIRECTIONS) {
    score += scoreLine(board, x, y, dx, dy, player);
  }
  return score;
}

export function chooseMove(board, difficulty) {
  const candidates = getCandidateMoves(board, difficulty === "EASY" ? 1 : 2);
  const aiPlayer = "AI";
  const humanPlayer = "HUMAN";

  // Try winning move
  const winningMove = findWinningMove(board, aiPlayer);
  if (winningMove) return winningMove;

  // Block opponent
  const blockMove = findWinningMove(board, humanPlayer);
  if (blockMove && difficulty !== "EASY") return blockMove;

  let bestMove = candidates[0];
  let bestScore = -Infinity;

  for (const move of candidates) {
    board[move.x][move.y] = aiPlayer;
    const attackScore = evaluateMove(board, move.x, move.y, aiPlayer);
    board[move.x][move.y] = null;

    board[move.x][move.y] = humanPlayer;
    const defenseScore = evaluateMove(board, move.x, move.y, humanPlayer);
    board[move.x][move.y] = null;

    const total = attackScore * 1.2 + defenseScore;
    if (total > bestScore) {
      bestScore = total;
      bestMove = move;
    }
  }

  return bestMove;
}

export function boardFull(board) {
  for (let x = 0; x < BOARD_SIZE; x += 1) {
    for (let y = 0; y < BOARD_SIZE; y += 1) {
      if (!board[x][y]) {
        return false;
      }
    }
  }
  return true;
}

export function getBoardSize() {
  return BOARD_SIZE;
}
