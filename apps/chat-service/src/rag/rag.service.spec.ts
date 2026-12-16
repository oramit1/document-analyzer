import type { Chat, File, Message } from '@app/db';
import type { EmbeddingProvider } from '@app/providers';
import {
  ErrorCode,
  FileStatus,
  MessageRole,
  MessageStatus,
  SseEventType,
  type SseEvent,
} from '@app/shared';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Types, type Model } from 'mongoose';
import type { ChatEventsPublisher } from '../events/chat-events.publisher.js';
import type { LlmPrompt, LlmStreamPart } from './llm-provider.js';
import { ANSWER_FAILED_MESSAGE, I_DONT_KNOW_ANSWER } from './rag.constants.js';
import { AnswerFailedError } from './rag.errors.js';
import { RagService } from './rag.service.js';
import { scoredChunk } from './test-sources.js';
import type { ScoredChunk } from './vector-store.js';

const CHAT_ID = new Types.ObjectId();
const FILE_ID = new Types.ObjectId();
const QUESTION_ID = new Types.ObjectId();
const CHUNK_ID = new Types.ObjectId().toHexString();
const QUESTION_CREATED_AT = new Date('2026-12-16T10:00:00.000Z');
const PREVIOUS_EXCHANGE: HistoryRow[] = [
  { role: MessageRole.Assistant, content: 'It lasts three years [1].' },
  { role: MessageRole.User, content: 'How long is the warranty?' },
];

function exec<T>(value: T) {
  return { exec: vi.fn(() => Promise.resolve(value)) };
}

async function* streamOf(parts: LlmStreamPart[]): AsyncIterable<LlmStreamPart> {
  for (const part of parts) {
    await Promise.resolve();
    yield part;
  }
}

interface HistoryRow {
  role: MessageRole;
  content: string;
}

interface SetupOptions {
  /** Answered messages before the question, newest first (as the query returns them). */
  history?: HistoryRow[];
  rewrite?: () => Promise<{
    text: string;
    usage: { inputTokens: number; outputTokens: number } | null;
  }>;
  taken?: boolean;
  fileStatus?: FileStatus;
  sources?: ScoredChunk[];
  minScore?: number;
  llmParts?: LlmStreamPart[];
  llmError?: Error;
}

function setup(options: SetupOptions = {}) {
  const order: string[] = [];
  const question = {
    _id: QUESTION_ID,
    chatId: CHAT_ID,
    userId: 'user-1',
    content: 'How long is the warranty?',
    createdAt: QUESTION_CREATED_AT,
  };
  const historyQuery = {
    sort: vi.fn(() => historyQuery),
    limit: vi.fn(() => historyQuery),
    exec: vi.fn(() => Promise.resolve([...(options.history ?? [])])),
  };
  const messageModel = {
    findOneAndUpdate: vi.fn(() => exec(options.taken === false ? null : question)),
    find: vi.fn(() => historyQuery),
    create: vi.fn(() => {
      order.push('save answer');
      return Promise.resolve({});
    }),
    updateOne: vi.fn((_filter: unknown, update: { $set: { status: MessageStatus } }) => {
      order.push(`question ${update.$set.status}`);
      return exec({ modifiedCount: 1 });
    }),
  };
  const chatModel = { findById: vi.fn(() => exec({ _id: CHAT_ID, fileId: FILE_ID })) };
  const fileModel = {
    findById: vi.fn(() => exec({ _id: FILE_ID, status: options.fileStatus ?? FileStatus.Ready })),
  };
  const embeddings = { embedQuery: vi.fn(() => Promise.resolve([1, 0])) };
  const vectorStore = {
    search: vi.fn(() =>
      Promise.resolve(options.sources ?? [scoredChunk({ chunkId: CHUNK_ID, page: 2 })]),
    ),
  };
  const llm = {
    model: 'test-llm',
    generate: vi.fn(
      options.rewrite ??
        (() =>
          Promise.resolve({
            text: '"What does the warranty of the Aurora X2 not cover?"\n',
            usage: { inputTokens: 50, outputTokens: 10 },
          })),
    ),
    stream: vi.fn<(prompt: LlmPrompt) => AsyncIterable<LlmStreamPart>>(() => {
      if (options.llmError) throw options.llmError;
      return streamOf(
        options.llmParts ?? [
          { text: 'Two years ', usage: null },
          { text: '[1].', usage: { inputTokens: 120, outputTokens: 6 } },
        ],
      );
    }),
  };
  const published: SseEvent[] = [];
  const events = {
    publish: vi.fn((_chatId: string, event: SseEvent) => {
      published.push(event);
      order.push(`publish ${event.type}`);
      return Promise.resolve();
    }),
  };
  const settings: Record<string, unknown> = {
    RETRIEVAL_TOP_K: 5,
    MIN_RELEVANCE_SCORE: options.minScore ?? 0,
    CHAT_HISTORY_LIMIT: 6,
  };
  const config = { getOrThrow: (key: string) => settings[key] } as unknown as ConfigService;
  const service = new RagService(
    messageModel as unknown as Model<Message>,
    chatModel as unknown as Model<Chat>,
    fileModel as unknown as Model<File>,
    embeddings as unknown as EmbeddingProvider,
    vectorStore,
    llm,
    events as unknown as ChatEventsPublisher,
    config,
  );
  return { service, messageModel, historyQuery, embeddings, vectorStore, llm, published, order };
}

describe('RagService', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('takes the question atomically from pending to answering', async () => {
    const { service, messageModel } = setup();

    await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

    expect(messageModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: QUESTION_ID, chatId: CHAT_ID, role: MessageRole.User, status: MessageStatus.Pending },
      { $set: { status: MessageStatus.Answering } },
      { returnDocument: 'after' },
    );
  });

  it('skips a question that is no longer pending', async () => {
    const { service, embeddings, published } = setup({ taken: false });

    await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

    expect(embeddings.embedQuery).not.toHaveBeenCalled();
    expect(published).toEqual([]);
  });

  it('searches the chat file with the embedded question', async () => {
    const { service, embeddings, vectorStore } = setup();

    await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

    expect(embeddings.embedQuery).toHaveBeenCalledWith('How long is the warranty?');
    expect(vectorStore.search).toHaveBeenCalledWith(FILE_ID.toHexString(), [1, 0], 5);
  });

  it('streams tokens, saves the answer, then publishes citations and done', async () => {
    const { service, messageModel, published, order } = setup();

    await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

    const answerId = (published[0].data as { messageId: string }).messageId;
    expect(published).toEqual([
      { type: SseEventType.Token, data: { messageId: answerId, text: 'Two years ' } },
      { type: SseEventType.Token, data: { messageId: answerId, text: '[1].' } },
      {
        type: SseEventType.Citations,
        data: {
          messageId: answerId,
          citations: [expect.objectContaining({ ref: 1, chunkId: CHUNK_ID, page: 2 })],
        },
      },
      { type: SseEventType.Done, data: { messageId: answerId } },
    ]);
    expect(order.slice(2)).toEqual([
      'save answer',
      'question answered',
      'publish citations',
      'publish done',
    ]);
    expect(messageModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: new Types.ObjectId(answerId),
        chatId: CHAT_ID,
        userId: 'user-1',
        role: MessageRole.Assistant,
        content: 'Two years [1].',
        status: MessageStatus.Answered,
        usage: { inputTokens: 120, outputTokens: 6 },
        citations: [expect.objectContaining({ ref: 1, chunkId: new Types.ObjectId(CHUNK_ID) })],
      }),
    );
  });

  it('answers "I don\'t know" without the LLM when no source reaches the threshold', async () => {
    const { service, llm, messageModel, published } = setup({
      minScore: 0.8,
      sources: [scoredChunk({ score: 0.5 })],
    });

    await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

    expect(llm.stream).not.toHaveBeenCalled();
    expect(published.map((event) => event.type)).toEqual([
      SseEventType.Token,
      SseEventType.Citations,
      SseEventType.Done,
    ]);
    expect(published[0].data).toEqual(expect.objectContaining({ text: I_DONT_KNOW_ANSWER }));
    expect(messageModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ content: I_DONT_KNOW_ANSWER, citations: [], usage: null }),
    );
  });

  it('answers "I don\'t know" when nothing was retrieved', async () => {
    const { service, llm } = setup({ sources: [] });

    await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

    expect(llm.stream).not.toHaveBeenCalled();
  });

  it('marks the question failed and publishes an error when the LLM fails', async () => {
    const { service, messageModel, published } = setup({ llmError: new Error('quota') });

    await expect(
      service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString()),
    ).rejects.toBeInstanceOf(AnswerFailedError);

    expect(messageModel.create).not.toHaveBeenCalled();
    expect(messageModel.updateOne).toHaveBeenCalledWith(
      { _id: QUESTION_ID, status: MessageStatus.Answering },
      { $set: { status: MessageStatus.Failed } },
    );
    expect(published).toEqual([
      {
        type: SseEventType.Error,
        data: {
          messageId: QUESTION_ID.toHexString(),
          code: ErrorCode.AnswerFailed,
          message: ANSWER_FAILED_MESSAGE,
        },
      },
    ]);
  });

  it('fails on an empty LLM answer', async () => {
    const { service } = setup({ llmParts: [{ text: '  ', usage: null }] });

    await expect(
      service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString()),
    ).rejects.toBeInstanceOf(AnswerFailedError);
  });

  it('fails when the file is not ready', async () => {
    const { service, embeddings } = setup({ fileStatus: FileStatus.Processing });

    await expect(
      service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString()),
    ).rejects.toBeInstanceOf(AnswerFailedError);
    expect(embeddings.embedQuery).not.toHaveBeenCalled();
  });

  describe('follow-up questions', () => {
    it('loads earlier answered messages of the chat, newest first, up to the limit', async () => {
      const { service, messageModel, historyQuery } = setup();

      await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

      expect(messageModel.find).toHaveBeenCalledWith({
        chatId: CHAT_ID,
        status: MessageStatus.Answered,
        createdAt: { $lt: QUESTION_CREATED_AT },
      });
      expect(historyQuery.sort).toHaveBeenCalledWith({ createdAt: -1 });
      expect(historyQuery.limit).toHaveBeenCalledWith(6);
    });

    it('makes no rewrite call for the first question of a chat', async () => {
      const { service, llm, embeddings } = setup({ history: [] });

      await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

      expect(llm.generate).not.toHaveBeenCalled();
      expect(embeddings.embedQuery).toHaveBeenCalledWith('How long is the warranty?');
      expect(llm.stream.mock.calls[0][0].user).not.toContain('Conversation so far');
    });

    it('searches with the rewritten question and answers the original one with history', async () => {
      const { service, llm, embeddings, messageModel } = setup({ history: PREVIOUS_EXCHANGE });

      await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

      const rewritePrompt = llm.generate.mock.calls[0][0];
      expect(rewritePrompt.user).toBe(
        [
          'Conversation:',
          'User: How long is the warranty?',
          'Assistant: It lasts three years.',
          '',
          'Latest question: How long is the warranty?',
        ].join('\n'),
      );
      expect(embeddings.embedQuery).toHaveBeenCalledWith(
        'What does the warranty of the Aurora X2 not cover?',
      );
      const answerPrompt = llm.stream.mock.calls[0][0].user;
      expect(answerPrompt).toContain(
        'Conversation so far:\nUser: How long is the warranty?\nAssistant: It lasts three years.',
      );
      expect(answerPrompt).toMatch(/Question: How long is the warranty\?$/);
      expect(messageModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ usage: { inputTokens: 170, outputTokens: 16 } }),
      );
    });

    it('falls back to the original question when the rewrite call fails', async () => {
      const { service, embeddings, messageModel, published } = setup({
        history: PREVIOUS_EXCHANGE,
        rewrite: () => Promise.reject(new Error('LLM unavailable')),
      });

      await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

      expect(embeddings.embedQuery).toHaveBeenCalledWith('How long is the warranty?');
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Rewrite failed, using the original question'),
      );
      expect(messageModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: MessageStatus.Answered }),
      );
      expect(published.at(-1)?.type).toBe(SseEventType.Done);
    });

    it('falls back to the original question when the rewrite is empty', async () => {
      const { service, embeddings } = setup({
        history: PREVIOUS_EXCHANGE,
        rewrite: () => Promise.resolve({ text: '  ', usage: null }),
      });

      await service.answer(CHAT_ID.toHexString(), QUESTION_ID.toHexString());

      expect(embeddings.embedQuery).toHaveBeenCalledWith('How long is the warranty?');
    });
  });
});
