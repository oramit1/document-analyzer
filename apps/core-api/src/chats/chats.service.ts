import {
  FileStatus,
  type ChatDetail,
  type ChatSummary,
  type ConfirmUploadRequest,
  type MessageDto,
  type UploadUrlRequest,
  type UploadUrlResponse,
} from '@app/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { chatAlreadyHasFile, chatNotFound, fileNotFound } from '../common/api-errors.js';
import { defaultUserId } from '../common/user-id.js';
import { FilesService } from '../files/files.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { toChatSummary } from './chat.mapper.js';
import { DEFAULT_CHAT_TITLE } from './chats.constants.js';
import { Chat, type ChatDocument } from './schemas/chat.schema.js';

@Injectable()
export class ChatsService {
  private readonly logger = new Logger(ChatsService.name);
  private readonly userId: string;

  constructor(
    @InjectModel(Chat.name) private readonly chatModel: Model<Chat>,
    private readonly filesService: FilesService,
    private readonly messagesService: MessagesService,
    config: ConfigService,
  ) {
    this.userId = defaultUserId(config);
  }

  async create(): Promise<ChatSummary> {
    const chat = await this.chatModel.create({ userId: this.userId, title: DEFAULT_CHAT_TITLE });
    this.logger.log(`Chat created chatId=${chat.id}`);
    return toChatSummary(chat);
  }

  async list(): Promise<ChatSummary[]> {
    const chats = await this.chatModel.find({ userId: this.userId }).sort({ updatedAt: -1 }).exec();
    return chats.map(toChatSummary);
  }

  async getDetail(chatId: string): Promise<ChatDetail> {
    const chat = await this.requireChat(chatId);
    const file = chat.fileId
      ? await this.filesService.findSummary(chat.fileId.toHexString())
      : null;
    return { ...toChatSummary(chat), file };
  }

  async getMessages(chatId: string): Promise<MessageDto[]> {
    await this.requireChat(chatId);
    return this.messagesService.listByChat(chatId);
  }

  /**
   * Attaches a new file to the chat. A previous file that is still `uploading` (its upload
   * failed or was abandoned) is replaced; any other file makes the chat refuse a new one.
   */
  async createUploadUrl(chatId: string, request: UploadUrlRequest): Promise<UploadUrlResponse> {
    const chat = await this.requireChat(chatId);
    const previousFileId = chat.fileId;
    if (previousFileId && !(await this.isStillUploading(previousFileId))) {
      throw chatAlreadyHasFile();
    }

    const upload = await this.filesService.createUpload(chatId, request);
    // Conditional update: of two concurrent uploads only one can attach its file.
    const claimed = await this.chatModel
      .findOneAndUpdate(
        { _id: chat._id, userId: this.userId, fileId: previousFileId },
        { $set: { fileId: new Types.ObjectId(upload.fileId), title: request.originalName } },
      )
      .exec();
    if (!claimed) {
      await this.filesService.discardUpload(upload.fileId);
      throw chatAlreadyHasFile();
    }
    if (previousFileId) {
      await this.filesService.discardUpload(previousFileId.toHexString());
    }
    return upload;
  }

  private async isStillUploading(fileId: Types.ObjectId): Promise<boolean> {
    const file = await this.filesService.findSummary(fileId.toHexString());
    return file?.status === FileStatus.Uploading;
  }

  /** Marks the file `processing`, saves the first question as pending, then queues ingestion. */
  async confirmUpload(chatId: string, request: ConfirmUploadRequest): Promise<ChatDetail> {
    const chat = await this.requireChat(chatId);
    if (chat.fileId?.toHexString() !== request.fileId) throw fileNotFound(request.fileId);

    const file = await this.filesService.confirmUpload(chatId, request.fileId);
    const question = request.question?.trim();
    if (question) {
      await this.messagesService.createPendingQuestion(chatId, question);
    }
    await this.filesService.enqueueIngest(request.fileId);
    return { ...toChatSummary(chat), file };
  }

  private async requireChat(chatId: string): Promise<ChatDocument> {
    const chat = await this.chatModel
      .findOne({ _id: new Types.ObjectId(chatId), userId: this.userId })
      .exec();
    if (!chat) throw chatNotFound(chatId);
    return chat;
  }
}
