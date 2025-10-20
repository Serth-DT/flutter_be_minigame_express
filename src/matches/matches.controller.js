import { validateMatchParams, validateReadyDto, validateMoveDto } from './matches.validators.js';

export class MatchesController {
  constructor({ matchesService }) {
    this.matchesService = matchesService;
  }

  getMatch = async (req, res) => {
    const params = validateMatchParams(req.params);
    const match = await this.matchesService.getMatch(params.id);
    res.json(match);
  };

  setReady = async (req, res) => {
    const params = validateMatchParams(req.params);
    const dto = validateReadyDto(req.body);
    await this.matchesService.setReady(req.user.id, params.id, dto.ready);
    res.status(204).send();
  };

  makeMove = async (req, res) => {
    const params = validateMatchParams(req.params);
    const dto = validateMoveDto(req.body);
    await this.matchesService.recordCaroMove(params.id, req.user.id, {
      x: dto.x,
      y: dto.y
    });
    res.status(204).send();
  };

  cancel = async (req, res) => {
    const params = validateMatchParams(req.params);
    await this.matchesService.cancelMatch(req.user.id, params.id);
    res.status(204).send();
  };
}

