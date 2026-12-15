import type { Chunk, File, Message } from '@app/db';
import {
  ANSWER_QUEUE,
  FileStatus,
  MessageRole,
  MessageStatus,
  type AnswerJobPayload,
} from '@app/shared';
import type { Queue } from 'bullmq';
import type { ConfigService } from '@nestjs/config';
import { Types, type Model } from 'mongoose';
import type { PageLines } from '../chunking/chunker.js';
import type { ChatEventsPublisher } from '../events/chat-events.publisher.js';
import { PermanentIngestError } from './ingestion.errors.js';
import { IngestionService } from './ingestion.service.js';

const FILE_ID = new Types.ObjectId();
const CHAT_ID = new Types.ObjectId();
const PDF_BYTES = new Uint8Array([37, 80, 68, 70]);

function exec<T>(value: T) {
  return { exec: vi.fn(() => Promise.resolve(value)) };
}

function setup(pages: PageLines[]) {
  const file = {
    _id: FILE_ID,
    chatId: CHAT_ID,
    userId: 'user-1',
    s3Key: `files/${FILE_ID.toHexString()}.pdf`,
  };
  const fileModel = {
    findById: vi.fn(() => exec<typeof file | null>(file)),
    updateOne: vi.fn(() => exec({ modifiedCount: 1 })),
    findOneAndUpdate: vi.fn(() => exec<typeof file | null>(file)),
  };
  const chunkModel = {
    deleteMany: vi.fn(() => exec({ deletedCount: 0 })),
    insertMany: vi.fn((docs: unknown[]) => Promise.resolve(docs)),
  };
  const pendingMessages: { _id: Types.ObjectId }[] = [];
  const sort = vi.fn(() => exec(pendingMessages));
  const messageModel = {
    updateMany: vi.fn(() => exec({ modifiedCount: 1 })),
    find: vi.fn(() => ({ sort })),
  };
  const answerQueue = { add: vi.fn(() => Promise.resolve({})) };
  const events = { publish: vi.fn(() => Promise.resolve()) };
  const storage = { getObject: vi.fn(() => Promise.resolve(PDF_BYTES)) };
  const parser = { parse: vi.fn(() => Promise.resolve({ pageCount: pages.length, pages })) };
  const embeddings = {
    model: 'gemini-embedding-001',
    dimensions: 3,
    embedDocuments: vi.fn((texts: readonly string[]) =>
      Promise.resolve(texts.map(() => [1, 0, 0])),
    ),
  };
  const config = {
    getOrThrow: (key: string) => ({ CHUNK_TARGET_TOKENS: 400, CHUNK_OVERLAP_LINES: 3 })[key],
  } as unknown as ConfigService;
  const service = new IngestionService(
    fileModel as unknown as Model<File>,
    chunkModel as unknown as Model<Chunk>,
    messageModel as unknown as Model<Message>,
    storage,
    parser,
    embeddings,
    answerQueue as unknown as Queue<AnswerJobPayload>,
    events as unknown as ChatEventsPublisher,
    config,
  );
  return {
    service,
    fileModel,
    chunkModel,
    messageModel,
    storage,
    parser,
    embeddings,
    answerQueue,
    events,
    pendingMessages,
  };
}

const TWO_PAGES: PageLines[] = [
  {
    pageNumber: 1,
    lines: [
      { lineNumber: 1, text: 'Intro' },
      { lineNumber: 2, text: 'Body' },
    ],
  },
  { pageNumber: 2, lines: [{ lineNumber: 1, text: 'Appendix' }] },
];

describe('IngestionService', () => {
  describe('ingest', () => {
    it('downloads, parses, chunks, embeds, stores chunks and marks the file ready', async () => {
      const { service, fileModel, chunkModel, storage, parser, embeddings } = setup(TWO_PAGES);

      await service.ingest(FILE_ID.toHexString());

      expect(storage.getObject).toHaveBeenCalledWith(`files/${FILE_ID.toHexString()}.pdf`);
      expect(parser.parse).toHaveBeenCalledWith(PDF_BYTES);
      expect(embeddings.embedDocuments).toHaveBeenCalledWith(['Intro\nBody', 'Appendix']);
      expect(chunkModel.insertMany).toHaveBeenCalledWith([
        expect.objectContaining({
          userId: 'user-1',
          fileId: FILE_ID,
          chunkIndex: 0,
          page: 1,
          startLine: 1,
          endLine: 2,
          text: 'Intro\nBody',
          embedding: [1, 0, 0],
          embeddingModel: 'gemini-embedding-001',
        }),
        expect.objectContaining({ chunkIndex: 1, page: 2, startLine: 1, endLine: 1 }),
      ]);
      expect(fileModel.updateOne).toHaveBeenCalledWith(
        { _id: FILE_ID },
        {
          $set: {
            status: FileStatus.Ready,
            pageCount: 2,
            embeddingModel: 'gemini-embedding-001',
            error: null,
          },
        },
      );
    });

    it('publishes ready after saving it, then queues each pending question', async () => {
      const { service, fileModel, events, answerQueue, pendingMessages, messageModel } =
        setup(TWO_PAGES);
      const first = new Types.ObjectId();
      const second = new Types.ObjectId();
      pendingMessages.push({ _id: first }, { _id: second });

      await service.ingest(FILE_ID.toHexString());

      expect(events.publish).toHaveBeenCalledWith(CHAT_ID.toHexString(), {
        type: 'status',
        data: { fileStatus: FileStatus.Ready },
      });
      expect(fileModel.updateOne.mock.invocationCallOrder[0]).toBeLessThan(
        events.publish.mock.invocationCallOrder[0],
      );
      expect(messageModel.find).toHaveBeenCalledWith({
        chatId: CHAT_ID,
        role: MessageRole.User,
        status: MessageStatus.Pending,
      });
      expect(answerQueue.add.mock.calls).toEqual([
        [
          ANSWER_QUEUE,
          { chatId: CHAT_ID.toHexString(), messageId: first.toHexString() },
          { jobId: first.toHexString() },
        ],
        [
          ANSWER_QUEUE,
          { chatId: CHAT_ID.toHexString(), messageId: second.toHexString() },
          { jobId: second.toHexString() },
        ],
      ]);
    });

    it('publishes ready but queues nothing when no question is pending', async () => {
      const { service, events, answerQueue } = setup(TWO_PAGES);

      await service.ingest(FILE_ID.toHexString());

      expect(events.publish).toHaveBeenCalledTimes(1);
      expect(answerQueue.add).not.toHaveBeenCalled();
    });

    it('deletes the file chunks before inserting, so a re-run is idempotent', async () => {
      const { service, chunkModel } = setup(TWO_PAGES);

      await service.ingest(FILE_ID.toHexString());

      expect(chunkModel.deleteMany).toHaveBeenCalledWith({ fileId: FILE_ID });
      expect(chunkModel.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
        chunkModel.insertMany.mock.invocationCallOrder[0],
      );
    });

    it('leaves stored chunks alone when embedding fails', async () => {
      const { service, chunkModel, embeddings, fileModel, events } = setup(TWO_PAGES);
      embeddings.embedDocuments.mockRejectedValue(new Error('429'));

      await expect(service.ingest(FILE_ID.toHexString())).rejects.toThrow('429');
      expect(chunkModel.deleteMany).not.toHaveBeenCalled();
      expect(fileModel.updateOne).not.toHaveBeenCalled();
      expect(events.publish).not.toHaveBeenCalled();
    });

    it('fails permanently when the PDF has no text', async () => {
      const { service, embeddings } = setup([{ pageNumber: 1, lines: [] }]);

      await expect(service.ingest(FILE_ID.toHexString())).rejects.toBeInstanceOf(
        PermanentIngestError,
      );
      expect(embeddings.embedDocuments).not.toHaveBeenCalled();
    });

    it('fails permanently when the file does not exist', async () => {
      const { service, fileModel, storage } = setup(TWO_PAGES);
      fileModel.findById.mockReturnValue(exec(null));

      await expect(service.ingest(FILE_ID.toHexString())).rejects.toBeInstanceOf(
        PermanentIngestError,
      );
      expect(storage.getObject).not.toHaveBeenCalled();
    });
  });

  describe('markFailed', () => {
    it('marks the file failed, fails pending questions, then publishes failed', async () => {
      const { service, fileModel, messageModel, events } = setup(TWO_PAGES);

      await service.markFailed(FILE_ID.toHexString(), 'broken');

      expect(fileModel.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: FILE_ID, status: { $ne: FileStatus.Ready } },
        { $set: { status: FileStatus.Failed, error: 'broken' } },
      );
      expect(messageModel.updateMany).toHaveBeenCalledWith(
        { chatId: CHAT_ID, role: MessageRole.User, status: MessageStatus.Pending },
        { $set: { status: MessageStatus.Failed } },
      );
      expect(events.publish).toHaveBeenCalledWith(CHAT_ID.toHexString(), {
        type: 'status',
        data: { fileStatus: FileStatus.Failed },
      });
    });

    it('does not touch messages or publish when the file is missing or already ready', async () => {
      const { service, fileModel, messageModel, events } = setup(TWO_PAGES);
      fileModel.findOneAndUpdate.mockReturnValue(exec(null));

      await service.markFailed(FILE_ID.toHexString(), 'broken');

      expect(messageModel.updateMany).not.toHaveBeenCalled();
      expect(events.publish).not.toHaveBeenCalled();
    });
  });
});
