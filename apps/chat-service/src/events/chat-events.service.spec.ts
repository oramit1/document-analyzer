import type { Chat, File } from '@app/db';
import { FileStatus, SseEventType, type SseEvent } from '@app/shared';
import { HttpException, type MessageEvent } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Types, type Model } from 'mongoose';
import { ChatEventsService } from './chat-events.service.js';
import type { ChatEventListener, ChatSubscriptionsService } from './chat-subscriptions.service.js';
import { HEARTBEAT_INTERVAL_MS } from './events.constants.js';

const CHAT_ID = new Types.ObjectId();
const FILE_ID = new Types.ObjectId();

function exec<T>(value: T) {
  return { exec: vi.fn(() => Promise.resolve(value)) };
}

function setup(fileStatus: FileStatus | null = FileStatus.Processing) {
  let listener: ChatEventListener | undefined;
  const unsubscribe = vi.fn(() => Promise.resolve());
  const subscriptions = {
    subscribe: vi.fn((_chatId: string, onEvent: ChatEventListener) => {
      listener = onEvent;
      return Promise.resolve(unsubscribe);
    }),
  };
  const chatModel = {
    exists: vi.fn(() => exec<{ _id: Types.ObjectId } | null>({ _id: CHAT_ID })),
    findOne: vi.fn(() => exec({ _id: CHAT_ID, fileId: fileStatus ? FILE_ID : null })),
  };
  const fileModel = { findById: vi.fn(() => exec({ _id: FILE_ID, status: fileStatus })) };
  const config = { getOrThrow: () => 'user-1' } as unknown as ConfigService;
  const service = new ChatEventsService(
    chatModel as unknown as Model<Chat>,
    fileModel as unknown as Model<File>,
    subscriptions as unknown as ChatSubscriptionsService,
    config,
  );
  const emit = (event: SseEvent) => listener?.(event);
  return { service, subscriptions, unsubscribe, chatModel, emit };
}

async function flush(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

describe('ChatEventsService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('subscribes before reading the current status, then sends that status first', async () => {
    const { service, subscriptions, chatModel } = setup(FileStatus.Processing);
    const received: MessageEvent[] = [];

    const subscription = service
      .stream(CHAT_ID.toHexString())
      .subscribe((event) => received.push(event));
    await flush();

    expect(subscriptions.subscribe.mock.invocationCallOrder[0]).toBeLessThan(
      chatModel.findOne.mock.invocationCallOrder[0],
    );
    expect(received[0]).toEqual({ type: 'status', data: { fileStatus: 'processing' } });
    subscription.unsubscribe();
  });

  it('forwards published chat events as SSE messages', async () => {
    const { service, emit } = setup();
    const received: MessageEvent[] = [];
    const subscription = service
      .stream(CHAT_ID.toHexString())
      .subscribe((event) => received.push(event));
    await flush();

    emit({ type: SseEventType.Status, data: { fileStatus: FileStatus.Ready } });

    expect(received.at(-1)).toEqual({ type: 'status', data: { fileStatus: 'ready' } });
    subscription.unsubscribe();
  });

  it('sends nothing first when the chat has no file yet', async () => {
    const { service } = setup(null);
    const received: MessageEvent[] = [];

    const subscription = service
      .stream(CHAT_ID.toHexString())
      .subscribe((event) => received.push(event));
    await flush();

    expect(received).toEqual([]);
    subscription.unsubscribe();
  });

  it('sends a heartbeat comment every 15 seconds', async () => {
    const { service } = setup();
    const received: MessageEvent[] = [];
    const subscription = service
      .stream(CHAT_ID.toHexString())
      .subscribe((event) => received.push(event));
    await flush();

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);

    expect(received.filter((event) => event.comment === 'heartbeat')).toHaveLength(2);
    subscription.unsubscribe();
  });

  it('unsubscribes and stops the heartbeat when the client disconnects', async () => {
    const { service, unsubscribe } = setup();
    const received: MessageEvent[] = [];
    const subscription = service
      .stream(CHAT_ID.toHexString())
      .subscribe((event) => received.push(event));
    await flush();

    subscription.unsubscribe();
    await flush();
    const countAfterClose = received.length;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(received).toHaveLength(countAfterClose);
  });

  it('unsubscribes right away when the client left while subscribing', async () => {
    const { service, unsubscribe } = setup();

    const subscription = service.stream(CHAT_ID.toHexString()).subscribe();
    subscription.unsubscribe();
    await flush();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('rejects an unknown chat with NOT_FOUND', async () => {
    const { service, chatModel } = setup();
    chatModel.exists.mockReturnValue(exec(null));

    const error: unknown = await service
      .assertChatExists(CHAT_ID.toHexString())
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(404);
    expect((error as HttpException).getResponse()).toMatchObject({ code: 'NOT_FOUND' });
  });
});
