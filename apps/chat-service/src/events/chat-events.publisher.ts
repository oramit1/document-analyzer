import { chatChannel, encodeChatEvent, type SseEvent } from '@app/shared';
import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants.js';

/** Publishes chat events on Redis Pub/Sub; whichever instance holds the SSE stream delivers them. */
@Injectable()
export class ChatEventsPublisher {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async publish(chatId: string, event: SseEvent): Promise<void> {
    await this.redis.publish(chatChannel(chatId), encodeChatEvent(event));
  }
}
