import { EventEmitter } from 'node:events';
import type { Redis } from 'ioredis';
import { ChatSubscriptionsService } from './chat-subscriptions.service.js';

class FakeSubscriber extends EventEmitter {
  subscribe = vi.fn(() => Promise.resolve(1));
  unsubscribe = vi.fn(() => Promise.resolve(0));
  quit = vi.fn(() => Promise.resolve('OK'));
}

function setup() {
  const redis = new FakeSubscriber();
  const service = new ChatSubscriptionsService(redis as unknown as Redis);
  const publish = (chatId: string, message: string) =>
    redis.emit('message', `chat:${chatId}`, message);
  return { service, redis, publish };
}

const READY = JSON.stringify({ type: 'status', data: { fileStatus: 'ready' } });

describe('ChatSubscriptionsService', () => {
  it('subscribes to a chat channel once, however many streams listen', async () => {
    const { service, redis } = setup();

    await service.subscribe('c1', vi.fn());
    await service.subscribe('c1', vi.fn());

    expect(redis.subscribe).toHaveBeenCalledTimes(1);
    expect(redis.subscribe).toHaveBeenCalledWith('chat:c1');
  });

  it('delivers decoded events to every listener of that chat only', async () => {
    const { service, publish } = setup();
    const first = vi.fn();
    const second = vi.fn();
    const other = vi.fn();
    await service.subscribe('c1', first);
    await service.subscribe('c1', second);
    await service.subscribe('c2', other);

    publish('c1', READY);

    const event = { type: 'status', data: { fileStatus: 'ready' } };
    expect(first).toHaveBeenCalledWith(event);
    expect(second).toHaveBeenCalledWith(event);
    expect(other).not.toHaveBeenCalled();
  });

  it('ignores malformed messages', async () => {
    const { service, publish } = setup();
    const listener = vi.fn();
    await service.subscribe('c1', listener);

    publish('c1', 'not json');

    expect(listener).not.toHaveBeenCalled();
  });

  it('unsubscribes the channel when the last listener leaves', async () => {
    const { service, redis, publish } = setup();
    const first = vi.fn();
    const leaveFirst = await service.subscribe('c1', first);
    const leaveSecond = await service.subscribe('c1', vi.fn());

    await leaveFirst();
    expect(redis.unsubscribe).not.toHaveBeenCalled();
    publish('c1', READY);
    expect(first).not.toHaveBeenCalled();

    await leaveSecond();
    expect(redis.unsubscribe).toHaveBeenCalledWith('chat:c1');
  });

  it('treats a second unsubscribe of the same listener as a no-op', async () => {
    const { service, redis } = setup();
    const leave = await service.subscribe('c1', vi.fn());

    await leave();
    await leave();

    expect(redis.unsubscribe).toHaveBeenCalledTimes(1);
  });
});
