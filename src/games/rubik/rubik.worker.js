import { parentPort } from 'worker_threads';
import Cube from 'cubejs';

Cube.initSolver();

parentPort.on('message', ({ facelets }) => {
  const started = Date.now();
  try {
    const cube = Cube.fromString(facelets.toUpperCase());
    const moves = cube.solve();
    const finished = Date.now();

    parentPort.postMessage({
      moves,
      length: moves.split(' ').filter(Boolean).length,
      timeMs: finished - started
    });
  } catch (error) {
    parentPort.postMessage({ error: error.message || 'Failed to solve cube' });
  }
});
