import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { validate } from '../common/utils/validation.js';

class SendMessageDto {
  constructor() {
    this.userId = undefined;
    this.content = undefined;
  }
}

class ListMessagesQueryDto {
  constructor() {
    this.userId = undefined;
    this.cursor = undefined;
    this.limit = 20;
  }
}

IsString()(SendMessageDto.prototype, 'userId');
IsString()(SendMessageDto.prototype, 'content');
MinLength(1)(SendMessageDto.prototype, 'content');
MaxLength(1000)(SendMessageDto.prototype, 'content');

IsString()(ListMessagesQueryDto.prototype, 'userId');
IsOptional()(ListMessagesQueryDto.prototype, 'cursor');
IsString()(ListMessagesQueryDto.prototype, 'cursor');
IsOptional()(ListMessagesQueryDto.prototype, 'limit');
IsInt()(ListMessagesQueryDto.prototype, 'limit');
Min(1)(ListMessagesQueryDto.prototype, 'limit');
Max(100)(ListMessagesQueryDto.prototype, 'limit');

export function validateSendMessageDto(payload) {
  const dto = validate(SendMessageDto, payload);
  dto.content = dto.content.trim();
  return dto;
}

export function validateListMessagesQuery(query) {
  // Manually convert limit to number if it's a string
  const processedQuery = { ...query };
  if (processedQuery.limit !== undefined && processedQuery.limit !== null) {
    processedQuery.limit = parseInt(processedQuery.limit, 10);
  }
  
  return validate(ListMessagesQueryDto, processedQuery, {
    transformOptions: {
      enableImplicitConversion: true
    }
  });
}
