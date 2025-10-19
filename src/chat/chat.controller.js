import { validateSendMessageDto, validateListMessagesQuery } from './chat.validators.js';

export class ChatController {
  constructor({ chatService }) {
    this.chatService = chatService;
  }

  send = async (req, res) => {
    const dto = validateSendMessageDto(req.body);
    const message = await this.chatService.sendMessage(req.user.id, dto);
    res.status(201).json(message);
  };

  list = async (req, res) => {
    const query = validateListMessagesQuery(req.query);
    const result = await this.chatService.listMessages(req.user.id, query.userId, query);
    res.json(result);
  };
}

