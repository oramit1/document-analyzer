import { chatChannel, decodeChatEvent, type SseEvent } from '@app/shared';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_SUBSCRIBER } from './events.constants.js';

export type ChatEventListener = (event: SseEvent) => void;
export type Unsubscribe = () => Promise<void>;

/**
 * One Redis subscriber connection per instance (separate from BullMQ), shared by every open SSE
 * stream. A chat channel is subscribed while at least one stream for that chat is open.
 */
@Injectable()
export class ChatSubscriptionsService implements OnModuleDestroy {
  private readonly logger = new Logger(ChatSubscriptionsService.name);
  private readonly listeners = new Map<string, Set<ChatEventListener>>();

  constructor(@Inject(REDIS_SUBSCRIBER) private readonly subscriber: Redis) {
    this.subscriber.on('message', (channel: string, message: string) =>
      this.dispatch(channel, message),
    );
  }

  async subscribe(chatId: string, listener: ChatEventListener): Promise<Unsubscribe> {
    const channel = chatChannel(chatId);
    let channelListeners = this.listeners.get(channel);
    if (!channelListeners) {
      channelListeners = new Set();
      this.listeners.set(channel, channelListeners);
      await this.subscriber.subscribe(channel);
    }
    channelListeners.add(listener);
    this.logger.log(`Subscribed chatId=${chatId} listeners=${channelListeners.size}`);
    return () => this.unsubscribe(chatId, listener);
  }

  private async unsubscribe(chatId: string, listener: ChatEventListener): Promise<void> {
    const channel = chatChannel(chatId);
    const channelListeners = this.listeners.get(channel);
    if (!channelListeners?.delete(listener)) return;
    this.logger.log(`Unsubscribed chatId=${chatId} listeners=${channelListeners.size}`);
    if (channelListeners.size > 0) return;
    this.listeners.delete(channel);
    await this.subscriber.unsubscribe(channel);
  }

  private dispatch(channel: string, message: string): void {
    const event = decodeChatEvent(message);
    if (!event) {
      this.logger.warn(`Ignored malformed event on ${channel}`);
      return;
    }
    for (const listener of this.listeners.get(channel) ?? []) listener(event);
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber.quit();
  }
}
