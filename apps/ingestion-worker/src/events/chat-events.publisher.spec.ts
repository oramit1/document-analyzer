import { FileStatus, SseEventType } from '@app/shared';
import type { Redis } from 'ioredis';
import { ChatEventsPublisher } from './chat-events.publisher.js';

describe('ChatEventsPublisher', () => {
  it('publishes the encoded event on the chat channel', async () => {
    const redis = { publish: vi.fn(() => Promise.resolve(1)) };
    const publisher = new ChatEventsPublisher(redis as unknown as Redis);

    await publisher.publish('c1', {
      type: SseEventType.Status,
      data: { fileStatus: FileStatus.Ready },
    });

    expect(redis.publish).toHaveBeenCalledWith(
      'chat:c1',
      JSON.stringify({ type: 'status', data: { fileStatus: 'ready' } }),
    );
  });
});
