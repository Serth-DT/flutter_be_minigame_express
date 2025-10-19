# Backend Notes

- Set `RUBIK_VISION_URL` in `.env` to point to the Python FastAPI service
  (default `http://localhost:8081`).
- When `/rubik/solve` is invoked without `facelets`, the backend forwards
  `images` to the vision service to obtain the 54-character cube string before
  running the solver.
- The legacy flow that accepts `facelets` continues to work unchanged.
