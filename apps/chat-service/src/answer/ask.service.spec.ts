import type { Chat, File, Message } from '@app/db';
import {
  ANSWER_QUEUE,
  type AnswerJobPayload,
  ErrorCode,
  FileStatus,
  MessageRole,
  MessageStatus,
} from '@app/shared';
import { HttpException, Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { Types, type Model } from 'mongoose';
import { AskService } from './ask.service.js';

const CHAT_ID = new Types.ObjectId();
const FILE_ID = new Types.ObjectId();
const MESSAGE_ID = new Types.ObjectId();

function exec<T>(value: T) {
  return { exec: vi.fn(() => Promise.resolve(value)) };
}

function setup(options: { chat?: boolean; fileStatus?: FileStatus | null } = {}) {
  const hasFile = options.fileStatus !== null;
  const chat = { _id: CHAT_ID, userId: 'user-1', fileId: hasFile ? FILE_ID : null };
  const chatModel = { findOne: vi.fn(() => exec(options.chat === false ? null : chat)) };
  const fileModel = {
    findById: vi.fn(() => exec({ _id: FILE_ID, status: options.fileStatus ?? FileStatus.Ready })),
  };
  const createdAt = new Date('2026-12-16T10:00:00.000Z');
  const messageModel = {
    create: vi.fn((fields: Record<string, unknown>) =>
      Promise.resolve({
        ...fields,
        _id: MESSAGE_ID,
        id: MESSAGE_ID.toHexString(),
        citations: [],
        createdAt,
      }),
    ),
  };
  const answerQueue = { add: vi.fn(() => Promise.resolve({})) };
  const config = { getOrThrow: () => 'user-1' } as unknown as ConfigService;
  const service = new AskService(
    chatModel as unknown as Model<Chat>,
    fileModel as unknown as Model<File>,
    messageModel as unknown as Model<Message>,
    answerQueue as unknown as Queue<AnswerJobPayload>,
    config,
  );
  return { service, chatModel, messageModel, answerQueue };
}

async function expectApiError(promise: Promise<unknown>, code: ErrorCode, status: number) {
  const error: unknown = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(HttpException);
  const httpError = error as HttpException;
  expect(httpError.getStatus()).toBe(status);
  expect(httpError.getResponse()).toEqual(expect.objectContaining({ code }));
}

describe('AskService', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('saves a pending user message, enqueues it and returns it', async () => {
    const { service, chatModel, messageModel, answerQueue } = setup();

    const message = await service.ask(CHAT_ID.toHexString(), '  What is covered?  ');

    expect(chatModel.findOne).toHaveBeenCalledWith({ _id: CHAT_ID, userId: 'user-1' });
    expect(messageModel.create).toHaveBeenCalledWith({
      userId: 'user-1',
      chatId: CHAT_ID,
      role: MessageRole.User,
      content: 'What is covered?',
      status: MessageStatus.Pending,
    });
    expect(answerQueue.add).toHaveBeenCalledWith(
      ANSWER_QUEUE,
      { chatId: CHAT_ID.toHexString(), messageId: MESSAGE_ID.toHexString() },
      { jobId: MESSAGE_ID.toHexString() },
    );
    expect(message).toEqual({
      id: MESSAGE_ID.toHexString(),
      chatId: CHAT_ID.toHexString(),
      role: MessageRole.User,
      content: 'What is covered?',
      status: MessageStatus.Pending,
      citations: [],
      createdAt: '2026-12-16T10:00:00.000Z',
    });
  });

  it('rejects an empty question', async () => {
    const { service, messageModel } = setup();

    await expectApiError(
      service.ask(CHAT_ID.toHexString(), '   '),
      ErrorCode.ValidationFailed,
      400,
    );
    expect(messageModel.create).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown chat', async () => {
    const { service } = setup({ chat: false });

    await expectApiError(service.ask(CHAT_ID.toHexString(), 'Q?'), ErrorCode.NotFound, 404);
  });

  it.each([FileStatus.Uploading, FileStatus.Processing, FileStatus.Failed, null])(
    'returns 409 when the file is %s',
    async (fileStatus) => {
      const { service, messageModel, answerQueue } = setup({ fileStatus });

      await expectApiError(
        service.ask(CHAT_ID.toHexString(), 'Q?'),
        ErrorCode.InvalidFileState,
        409,
      );
      expect(messageModel.create).not.toHaveBeenCalled();
      expect(answerQueue.add).not.toHaveBeenCalled();
    },
  );
});
