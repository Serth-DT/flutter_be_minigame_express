import { validateSudokuStartDto, validateSudokuSubmitDto } from './sudoku.validators.js';

export class SudokuController {
  constructor({ sudokuService }) {
    this.sudokuService = sudokuService;
  }

  start = async (req, res) => {
    const dto = validateSudokuStartDto(req.body);
    const result = await this.sudokuService.startGame(req.user.id, dto);
    res.json(result);
  };

  submit = async (req, res) => {
    const dto = validateSudokuSubmitDto(req.body);
    const result = await this.sudokuService.submitSolution(req.user.id, dto);
    res.json(result);
  };
}

