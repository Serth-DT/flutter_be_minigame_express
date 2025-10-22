import { asClass } from "awilix";
import { HealthService } from "./health/health.service.js";
import { TokenService } from "./auth/token.service.js";
import { AuthService } from "./auth/auth.service.js";
import { ScoresService } from "./scores/scores.service.js";
import { LeaderboardService } from "./leaderboard/leaderboard.service.js";
import { SudokuService } from "./games/sudoku/sudoku.service.js";
import { CaroService } from "./games/caro/caro.service.js";
import { PuzzleService } from "./games/puzzle/puzzle.service.js";
import { RubikService } from "./games/rubik/rubik.service.js";
import { RubikVisionService } from "./games/rubik/rubik-vision.service.js";
import { FriendsService } from "./friends/friends.service.js";
import { ChatService } from "./chat/chat.service.js";
import { InvitesService } from "./invites/invites.service.js";
import { MatchesService } from "./matches/matches.service.js";
import { StatsService } from "./stats/stats.service.js";
import { PresenceService } from "./presence/presence.service.js";


// Đăng ký services nghiệp vụ vào container 
export function registerModules(container) {
  container.register({
    healthService: asClass(HealthService).singleton(),
    tokenService: asClass(TokenService).singleton(),
    authService: asClass(AuthService).singleton(),
    statsService: asClass(StatsService).singleton(),
    scoresService: asClass(ScoresService).singleton(),
    leaderboardService: asClass(LeaderboardService).singleton(),
    sudokuService: asClass(SudokuService).singleton(),
    caroService: asClass(CaroService).singleton(),
    puzzleService: asClass(PuzzleService).singleton(),
    rubikVisionService: asClass(RubikVisionService).singleton(),
    rubikService: asClass(RubikService).singleton(),
    friendsService: asClass(FriendsService).singleton(),
    chatService: asClass(ChatService).singleton(),
    matchesService: asClass(MatchesService).singleton(),
    invitesService: asClass(InvitesService).singleton(),
    presenceService: asClass(PresenceService).singleton(),
  });

  
}
