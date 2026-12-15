import { chatChannel, encodeChatEvent, type SseEvent } from '@app/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants.js';

/** Publishes chat events on Redis Pub/Sub, on a connection separate from BullMQ's. */
@Injectable()
export class ChatEventsPublisher {
  private readonly logger = new Logger(ChatEventsPublisher.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async publish(chatId: string, event: SseEvent): Promise<void> {
    const receivers = await this.redis.publish(chatChannel(chatId), encodeChatEvent(event));
    this.logger.log(`Published ${event.type} chatId=${chatId} receivers=${receivers}`);
  }
}
