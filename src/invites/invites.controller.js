import {
  validateCreateInviteDto,
  validateInviteCodeParams,
  validateInviteQuery
} from './invites.validators.js';

export class InvitesController {
  constructor({ invitesService }) {
    this.invitesService = invitesService;
  }

  create = async (req, res) => {
    const dto = validateCreateInviteDto(req.body);
    const invite = await this.invitesService.createInvite(req.user.id, dto);
    res.status(201).json(invite);
  };

  accept = async (req, res) => {
    const params = validateInviteCodeParams(req.params);
    const match = await this.invitesService.acceptInvite(req.user.id, params.code);
    res.json({ matchId: match.id });
  };

  decline = async (req, res) => {
    const params = validateInviteCodeParams(req.params);
    await this.invitesService.declineInvite(req.user.id, params.code);
    res.status(204).send();
  };

  cancel = async (req, res) => {
    const params = validateInviteCodeParams(req.params);
    await this.invitesService.cancelInvite(req.user.id, params.code);
    res.status(204).send();
  };

  listMine = async (req, res) => {
    const query = validateInviteQuery(req.query);
    const invites = await this.invitesService.listInvites(req.user.id, query.status);
    res.json({ data: invites });
  };
}

