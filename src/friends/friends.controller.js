import {
  validateFriendRequestDto,
  validateFriendAcceptDto,
  validateFriendIdParams,
  validateFriendSearchQuery
} from './friends.validators.js';

export class FriendsController {
  constructor({ friendsService }) {
    this.friendsService = friendsService;
  }

  request = async (req, res) => {
    const dto = validateFriendRequestDto(req.body);
    const friend = await this.friendsService.requestFriend(req.user.id, dto.userId);
    res.status(201).json(friend);
  };

  accept = async (req, res) => {
    const dto = validateFriendAcceptDto(req.body);
    const friend = await this.friendsService.acceptFriend(req.user.id, dto.friendId);
    res.json(friend);
  };

  list = async (req, res) => {
    const friends = await this.friendsService.listFriends(req.user.id);
    res.json({ data: friends });
  };

  search = async (req, res) => {
    const query = validateFriendSearchQuery(req.query);
    const results = await this.friendsService.searchFriends(
      req.user.id,
      query.query || '',
      query.limit
    );
    res.json({ data: results });
  };

  remove = async (req, res) => {
    const params = validateFriendIdParams(req.params);
    await this.friendsService.removeFriend(req.user.id, params.friendId);
    res.status(204).end();
  };
}
