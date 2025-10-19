import { validateCreateScoreDto, validateScoresQuery } from './scores.validators.js';

export class ScoresController {
  constructor({ scoresService }) {
    this.scoresService = scoresService;
  }

  create = async (req, res) => {
    const dto = validateCreateScoreDto(req.body);
    const score = await this.scoresService.createScore(
      req.user.id,
      dto,
      req.headers['idempotency-key']
    );
    res.status(201).json(score);
  };

  listMine = async (req, res) => {
    const query = validateScoresQuery(req.query);
    const result = await this.scoresService.listForUser(req.user.id, query);
    res.json(result);
  };
}

