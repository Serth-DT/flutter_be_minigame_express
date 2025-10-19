import { validateLeaderboardQuery } from './leaderboard.validators.js';

export class LeaderboardController {
  constructor({ leaderboardService }) {
    this.leaderboardService = leaderboardService;
  }

  getLeaderboard = async (req, res) => {
    const query = validateLeaderboardQuery(req.query);
    const data = await this.leaderboardService.getLeaderboard(query);
    res.json({ data });
  };
}

