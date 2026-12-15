import { MessageRole, MessageStatus, type MessageDto } from '@app/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { defaultUserId } from '../common/user-id.js';
import { Message } from './schemas/message.schema.js';
import { toMessageDto } from './message.mapper.js';

@Injectable()
export class MessagesService {
  private readonly userId: string;

  constructor(
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    config: ConfigService,
  ) {
    this.userId = defaultUserId(config);
  }

  async createPendingQuestion(chatId: string, content: string): Promise<MessageDto> {
    const message = await this.messageModel.create({
      userId: this.userId,
      chatId: new Types.ObjectId(chatId),
      role: MessageRole.User,
      content,
      status: MessageStatus.Pending,
    });
    return toMessageDto(message);
  }

  async listByChat(chatId: string): Promise<MessageDto[]> {
    const messages = await this.messageModel
      .find({ userId: this.userId, chatId: new Types.ObjectId(chatId) })
      .sort({ createdAt: 1 })
      .exec();
    return messages.map(toMessageDto);
  }
}
