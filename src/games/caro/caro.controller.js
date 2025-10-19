import { validateCaroMoveDto } from './caro.validators.js';

export class CaroController {
  constructor({ caroService }) {
    this.caroService = caroService;
  }

  newGame = async (_req, res) => {
    const result = this.caroService.newGame();
    res.json(result);
  };

  move = async (req, res) => {
    const dto = validateCaroMoveDto(req.body);
    const result = this.caroService.processMove(dto);
    res.json(result);
  };
}

