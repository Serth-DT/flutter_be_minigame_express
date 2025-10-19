import {
  validateRegisterDto,
  validateLoginDto,
  validateRefreshDto,
  validateLogoutDto
} from './auth.validators.js';

export class AuthController {
  constructor({ authService }) {
    this.authService = authService;
  }

  register = async (req, res) => {
    const dto = validateRegisterDto(req.body);
    const user = await this.authService.register(dto);
    res.status(201).json(user);
  };

  login = async (req, res) => {
    const dto = validateLoginDto(req.body);
    const result = await this.authService.login(dto);
    res.json(result.tokens);
  };

  refresh = async (req, res) => {
    const dto = validateRefreshDto(req.body);
    const result = await this.authService.rotateRefreshToken(dto.refreshToken);
    res.json(result.tokens);
  };

  logout = async (req, res) => {
    const dto = validateLogoutDto(req.body);
    await this.authService.logout(dto.refreshToken);
    res.status(204).send();
  };
}
