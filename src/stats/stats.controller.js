import { validateRecordStatDto } from "./stats.validators.js";

export class StatsController {
  constructor({ statsService }) {
    this.statsService = statsService;
  }

  recordEvent = async (req, res) => {
    const dto = validateRecordStatDto(req.body);
    const stat = await this.statsService.recordEvent(req.user.id, dto);
    res.status(201).json(stat);
  };

  summary = async (req, res) => {
    const summary = await this.statsService.getSummary(req.user.id);
    res.json(summary);
  };
}
