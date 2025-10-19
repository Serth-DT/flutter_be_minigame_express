export class UsersController {
  constructor({ authService }) {
    this.authService = authService;
  }

  me = async (req, res) => {
    const profile = await this.authService.getProfile(req.user.id);
    res.json(profile);
  };
}

