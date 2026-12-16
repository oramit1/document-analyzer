import { Chat, File, Message, toMessageDto } from '@app/db';
import {
  ANSWER_QUEUE,
  FileStatus,
  MessageRole,
  MessageStatus,
  type AnswerJobPayload,
  type MessageDto,
} from '@app/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Queue } from 'bullmq';
import { Types, type Model } from 'mongoose';
import { chatNotFound, emptyQuestion, fileNotReady } from './ask.errors.js';

@Injectable()
export class AskService {
  private readonly logger = new Logger(AskService.name);
  private readonly userId: string;

  constructor(
    @InjectModel(Chat.name) private readonly chatModel: Model<Chat>,
    @InjectModel(File.name) private readonly fileModel: Model<File>,
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectQueue(ANSWER_QUEUE) private readonly answerQueue: Queue<AnswerJobPayload>,
    config: ConfigService,
  ) {
    this.userId = config.getOrThrow<string>('DEFAULT_USER_ID');
  }

  /** Saves the question as `pending` and hands it to the `answer` queue (flow B1). */
  async ask(chatId: string, rawQuestion: string): Promise<MessageDto> {
    const question = rawQuestion.trim();
    if (!question) throw emptyQuestion();
    const chat = await this.chatModel
      .findOne({ _id: new Types.ObjectId(chatId), userId: this.userId })
      .exec();
    if (!chat) throw chatNotFound(chatId);
    const file = chat.fileId ? await this.fileModel.findById(chat.fileId).exec() : null;
    if (file?.status !== FileStatus.Ready) throw fileNotReady();

    const message = await this.messageModel.create({
      userId: chat.userId,
      chatId: chat._id,
      role: MessageRole.User,
      content: question,
      status: MessageStatus.Pending,
    });
    const messageId = message._id.toHexString();
    // jobId = messageId: asking can never queue the same question twice.
    await this.answerQueue.add(ANSWER_QUEUE, { chatId, messageId }, { jobId: messageId });
    this.logger.log(`Question queued chatId=${chatId} messageId=${messageId}`);
    return toMessageDto(message);
  }
}
