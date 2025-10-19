import rateLimit from 'express-rate-limit';
import { validateRubikSolveDto } from './rubik.validators.js';

export function createRubikRateLimiter(config) {
  return rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: Math.floor(config.rateLimit.max / 4) || 30,
    message: 'Too many Rubik solve requests'
  });
}

export class RubikController {
  constructor({ rubikService }) {
    this.rubikService = rubikService;
  }

  solve = async (req, res) => {
    const dto = validateRubikSolveDto(req.body);
    const result = await this.rubikService.solve(dto);
    res.json(result);
  };
}

