import { validatePuzzleStartDto, validatePuzzleSubmitDto } from './puzzle.validators.js';

export class PuzzleController {
  constructor({ puzzleService }) {
    this.puzzleService = puzzleService;
  }

  start = async (req, res) => {
    const dto = validatePuzzleStartDto(req.body);
    const result = await this.puzzleService.startGame(req.user.id, dto);
    res.json(result);
  };

  submit = async (req, res) => {
    const dto = validatePuzzleSubmitDto(req.body);
    const result = await this.puzzleService.submit(req.user.id, dto);
    res.json(result);
  };
}

