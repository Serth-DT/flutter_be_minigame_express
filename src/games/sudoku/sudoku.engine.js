const SIZE = 9;
const BOX = 3;

function cloneBoard(board) {
  return Array.from(board);
}

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function getRow(index) {
  return Math.floor(index / SIZE);
}

function getCol(index) {
  return index % SIZE;
}

function isSafe(board, row, col, value) {
  for (let i = 0; i < SIZE; i += 1) {
    if (board[row * SIZE + i] === value) return false;
    if (board[i * SIZE + col] === value) return false;
  }

  const startRow = Math.floor(row / BOX) * BOX;
  const startCol = Math.floor(col / BOX) * BOX;

  for (let r = 0; r < BOX; r += 1) {
    for (let c = 0; c < BOX; c += 1) {
      if (board[(startRow + r) * SIZE + (startCol + c)] === value) {
        return false;
      }
    }
  }

  return true;
}

function findEmpty(board) {
  for (let i = 0; i < board.length; i += 1) {
    if (board[i] === 0) {
      return i;
    }
  }
  return -1;
}

function solveBoard(board) {
  const index = findEmpty(board);
  if (index === -1) return true;

  const row = getRow(index);
  const col = getCol(index);
  const numbers = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);

  for (const value of numbers) {
    if (isSafe(board, row, col, value)) {
      board[index] = value;
      if (solveBoard(board)) return true;
      board[index] = 0;
    }
  }

  return false;
}

function countSolutions(board, limit = 2) {
  const index = findEmpty(board);
  if (index === -1) {
    return 1;
  }

  let count = 0;
  const row = getRow(index);
  const col = getCol(index);

  for (let value = 1; value <= 9; value += 1) {
    if (isSafe(board, row, col, value)) {
      board[index] = value;
      count += countSolutions(board, limit);
      if (count >= limit) {
        board[index] = 0;
        return count;
      }
      board[index] = 0;
    }
  }

  return count;
}

function generateSolvedBoard() {
  const board = new Array(SIZE * SIZE).fill(0);
  solveBoard(board);
  return board;
}

function removeCells(board, removals) {
  const puzzle = cloneBoard(board);
  const indices = shuffle(Array.from({ length: SIZE * SIZE }, (_, i) => i));
  let removed = 0;
  let pointer = 0;

  while (removed < removals && pointer < indices.length) {
    const index = indices[pointer];
    pointer += 1;
    const backup = puzzle[index];
    if (backup === 0) continue;

    puzzle[index] = 0;
    const puzzleClone = cloneBoard(puzzle);
    const solutions = countSolutions(puzzleClone);
    if (solutions !== 1) {
      puzzle[index] = backup;
      continue;
    }
    removed += 1;
  }

  return puzzle;
}

export function generateSudokuPuzzle(difficulty) {
  const solved = generateSolvedBoard();
  const removalMap = {
    EASY: 5,
    MEDIUM: 45,
    HARD: 55
  };
  const removals = removalMap[difficulty] || removalMap.MEDIUM;
  const puzzle = removeCells(solved, removals);
  return { puzzle, solution: solved };
}

export function verifySudokuSolution(puzzle, solution) {
  if (!Array.isArray(solution) || solution.length !== 81) {
    return false;
  }

  // ensure puzzle numbers preserved
  for (let i = 0; i < puzzle.length; i += 1) {
    if (puzzle[i] !== 0 && puzzle[i] !== solution[i]) {
      return false;
    }
  }

  for (let row = 0; row < SIZE; row += 1) {
    const rowSet = new Set();
    for (let col = 0; col < SIZE; col += 1) {
      const value = solution[row * SIZE + col];
      if (value < 1 || value > 9 || rowSet.has(value)) return false;
      rowSet.add(value);
    }
  }

  for (let col = 0; col < SIZE; col += 1) {
    const colSet = new Set();
    for (let row = 0; row < SIZE; row += 1) {
      const value = solution[row * SIZE + col];
      if (value < 1 || value > 9 || colSet.has(value)) return false;
      colSet.add(value);
    }
  }

  for (let boxRow = 0; boxRow < SIZE; boxRow += BOX) {
    for (let boxCol = 0; boxCol < SIZE; boxCol += BOX) {
      const set = new Set();
      for (let r = 0; r < BOX; r += 1) {
        for (let c = 0; c < BOX; c += 1) {
          const value = solution[(boxRow + r) * SIZE + (boxCol + c)];
          if (value < 1 || value > 9 || set.has(value)) return false;
          set.add(value);
        }
      }
    }
  }

  return true;
}

