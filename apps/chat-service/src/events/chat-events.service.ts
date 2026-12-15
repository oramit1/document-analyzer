import { Chat, File } from '@app/db';
import { ErrorCode, SseEventType, type SseEvent } from '@app/shared';
import { Injectable, Logger, type MessageEvent, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { Observable } from 'rxjs';
import { ChatSubscriptionsService, type Unsubscribe } from './chat-subscriptions.service.js';
import { HEARTBEAT_COMMENT, HEARTBEAT_INTERVAL_MS } from './events.constants.js';

@Injectable()
export class ChatEventsService {
  private readonly logger = new Logger(ChatEventsService.name);
  private readonly userId: string;

  constructor(
    @InjectModel(Chat.name) private readonly chatModel: Model<Chat>,
    @InjectModel(File.name) private readonly fileModel: Model<File>,
    private readonly subscriptions: ChatSubscriptionsService,
    config: ConfigService,
  ) {
    this.userId = config.getOrThrow<string>('DEFAULT_USER_ID');
  }

  /** Throws NOT_FOUND before the stream starts, so the client gets a normal HTTP error. */
  async assertChatExists(chatId: string): Promise<void> {
    const exists = await this.chatModel
      .exists({ _id: new Types.ObjectId(chatId), userId: this.userId })
      .exec();
    if (!exists) {
      throw new NotFoundException({
        code: ErrorCode.NotFound,
        message: `Chat ${chatId} not found`,
      });
    }
  }

  /**
   * Live events for one chat: subscribes to its channel first, then sends the current file status
   * from MongoDB (so an update published in between is never missed), plus a heartbeat comment.
   */
  stream(chatId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      let unsubscribe: Unsubscribe | undefined;
      let closed = false;
      const heartbeat = setInterval(
        () => subscriber.next({ comment: HEARTBEAT_COMMENT }),
        HEARTBEAT_INTERVAL_MS,
      );

      const start = async (): Promise<void> => {
        unsubscribe = await this.subscriptions.subscribe(chatId, (event) =>
          subscriber.next(toMessageEvent(event)),
        );
        // The client may have gone while we were subscribing.
        if (closed) return this.release(chatId, unsubscribe);
        const current = await this.currentStatus(chatId);
        if (current) subscriber.next(toMessageEvent(current));
      };
      start().catch((error: unknown) => subscriber.error(error));

      return () => {
        closed = true;
        clearInterval(heartbeat);
        if (unsubscribe) void this.release(chatId, unsubscribe);
      };
    });
  }

  private async currentStatus(chatId: string): Promise<SseEvent | null> {
    const chat = await this.chatModel
      .findOne({ _id: new Types.ObjectId(chatId), userId: this.userId })
      .exec();
    if (!chat?.fileId) return null;
    const file = await this.fileModel.findById(chat.fileId).exec();
    if (!file) return null;
    return { type: SseEventType.Status, data: { fileStatus: file.status } };
  }

  private async release(chatId: string, unsubscribe: Unsubscribe): Promise<void> {
    try {
      await unsubscribe();
    } catch (error) {
      this.logger.error(
        `Could not unsubscribe chatId=${chatId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}

function toMessageEvent(event: SseEvent): MessageEvent {
  return { type: event.type, data: event.data };
}
