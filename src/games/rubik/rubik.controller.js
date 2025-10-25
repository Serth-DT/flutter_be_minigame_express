import rateLimit from 'express-rate-limit';
import { validateRubikCalibrateDto, validateRubikPaletteDto, validateRubikSolveDto } from './rubik.validators.js';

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
    const result = await this.rubikService.solve(dto, req.user?.id);
    res.json(result);
  };

  calibrate = async (req, res) => {
    const dto = validateRubikCalibrateDto(req.body);
    const result = await this.rubikService.calibrate(dto, req.user?.id);
    res.json(result);
  };

  getPalette = async (req, res) => {
    const result = await this.rubikService.getPalette(req.user?.id);
    res.json(result);
  };

  savePalette = async (req, res) => {
    const dto = validateRubikPaletteDto(req.body);
    const result = await this.rubikService.savePalette(dto, req.user?.id);
    res.json(result);
  };

  clearPalette = async (req, res) => {
    await this.rubikService.clearPalette(req.user?.id);
    res.status(204).end();
  };
}
