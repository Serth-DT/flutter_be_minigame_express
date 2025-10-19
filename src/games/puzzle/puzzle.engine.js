function createSolved(grid) {
  const tiles = [];
  const total = grid * grid;
  for (let i = 1; i < total; i += 1) {
    tiles.push(i);
  }
  tiles.push(0);
  return tiles;
}

function swap(tiles, i, j) {
  const temp = tiles[i];
  tiles[i] = tiles[j];
  tiles[j] = temp;
}

function getZeroIndex(tiles) {
  return tiles.indexOf(0);
}

function moveZero(tiles, grid, direction) {
  const zeroIndex = getZeroIndex(tiles);
  const row = Math.floor(zeroIndex / grid);
  const col = zeroIndex % grid;

  let targetIndex = zeroIndex;
  if (direction === 'up' && row < grid - 1) targetIndex = zeroIndex + grid;
  if (direction === 'down' && row > 0) targetIndex = zeroIndex - grid;
  if (direction === 'left' && col < grid - 1) targetIndex = zeroIndex + 1;
  if (direction === 'right' && col > 0) targetIndex = zeroIndex - 1;

  if (targetIndex !== zeroIndex) {
    swap(tiles, zeroIndex, targetIndex);
  }
}

const DIRECTIONS = ['up', 'down', 'left', 'right'];

export function generatePuzzle(grid) {
  const tiles = createSolved(grid);
  const shuffleMoves = grid * grid * 20;

  for (let i = 0; i < shuffleMoves; i += 1) {
    const direction = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
    moveZero(tiles, grid, direction);
  }

  return tiles;
}

