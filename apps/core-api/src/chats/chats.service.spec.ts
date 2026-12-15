import { ErrorCode, FileStatus, type FileSummary, type UploadUrlRequest } from '@app/shared';
import { HttpException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Types, type Model } from 'mongoose';
import type { FilesService } from '../files/files.service.js';
import type { MessagesService } from '../messages/messages.service.js';
import { ChatsService } from './chats.service.js';
import type { Chat } from './schemas/chat.schema.js';

const CHAT_ID = new Types.ObjectId();
const FILE_ID = new Types.ObjectId();
const NOW = new Date('2026-01-01T00:00:00.000Z');
const UPLOAD: UploadUrlRequest = {
  originalName: 'report.pdf',
  sizeBytes: 10,
  contentType: 'application/pdf',
};
const PROCESSING_FILE: FileSummary = {
  id: FILE_ID.toHexString(),
  originalName: 'report.pdf',
  sizeBytes: 10,
  status: FileStatus.Processing,
  error: null,
};

function exec<T>(value: T) {
  return { exec: vi.fn(() => Promise.resolve(value)) };
}

function chatDoc(fileId: Types.ObjectId | null, title = 'New chat') {
  return { _id: CHAT_ID, id: CHAT_ID.toHexString(), title, fileId, createdAt: NOW, updatedAt: NOW };
}

function setup() {
  const chatModel = {
    create: vi.fn((doc: { title: string }) => Promise.resolve(chatDoc(null, doc.title))),
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
  };
  const filesService = {
    createUpload: vi.fn(() =>
      Promise.resolve({ fileId: FILE_ID.toHexString(), uploadUrl: 'https://s3.local/signed' }),
    ),
    discardUpload: vi.fn(() => Promise.resolve(true)),
    findSummary: vi.fn<(fileId: string) => Promise<FileSummary | null>>(() =>
      Promise.resolve(PROCESSING_FILE),
    ),
    confirmUpload: vi.fn(() => Promise.resolve(PROCESSING_FILE)),
    enqueueIngest: vi.fn(() => Promise.resolve()),
  };
  const messagesService = {
    createPendingQuestion: vi.fn(() => Promise.resolve()),
    listByChat: vi.fn(() => Promise.resolve([])),
  };
  const config = { getOrThrow: () => 'user-1' } as unknown as ConfigService;
  const service = new ChatsService(
    chatModel as unknown as Model<Chat>,
    filesService as unknown as FilesService,
    messagesService as unknown as MessagesService,
    config,
  );
  return { service, chatModel, filesService, messagesService };
}

async function expectApiError(promise: Promise<unknown>, code: ErrorCode, status: number) {
  const error: unknown = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(HttpException);
  expect((error as HttpException).getStatus()).toBe(status);
  expect((error as HttpException).getResponse()).toMatchObject({ code });
}

describe('ChatsService', () => {
  it('creates a chat for the default user', async () => {
    const { service, chatModel } = setup();

    const chat = await service.create();

    expect(chatModel.create).toHaveBeenCalledWith({ userId: 'user-1', title: 'New chat' });
    expect(chat).toEqual({
      id: CHAT_ID.toHexString(),
      title: 'New chat',
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
  });

  it('lists the user chats newest first', async () => {
    const { service, chatModel } = setup();
    const sort = vi.fn(() => exec([chatDoc(null)]));
    chatModel.find.mockReturnValue({ sort });

    const chats = await service.list();

    expect(chatModel.find).toHaveBeenCalledWith({ userId: 'user-1' });
    expect(sort).toHaveBeenCalledWith({ updatedAt: -1 });
    expect(chats).toHaveLength(1);
  });

  it('returns chat detail with its file', async () => {
    const { service, chatModel } = setup();
    chatModel.findOne.mockReturnValue(exec(chatDoc(FILE_ID, 'report.pdf')));

    const detail = await service.getDetail(CHAT_ID.toHexString());

    expect(detail.title).toBe('report.pdf');
    expect(detail.file).toEqual(PROCESSING_FILE);
  });

  it('throws NOT_FOUND for an unknown chat', async () => {
    const { service, chatModel } = setup();
    chatModel.findOne.mockReturnValue(exec(null));

    await expectApiError(service.getDetail(CHAT_ID.toHexString()), ErrorCode.NotFound, 404);
  });

  describe('createUploadUrl', () => {
    it('attaches the new file to the chat and uses the file name as title', async () => {
      const { service, chatModel } = setup();
      chatModel.findOne.mockReturnValue(exec(chatDoc(null)));
      chatModel.findOneAndUpdate.mockReturnValue(exec(chatDoc(FILE_ID)));

      const result = await service.createUploadUrl(CHAT_ID.toHexString(), UPLOAD);

      expect(result.fileId).toBe(FILE_ID.toHexString());
      expect(chatModel.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: CHAT_ID, userId: 'user-1', fileId: null },
        { $set: { fileId: FILE_ID, title: 'report.pdf' } },
      );
    });

    it('rejects a chat whose file is past uploading', async () => {
      const { service, chatModel, filesService } = setup();
      chatModel.findOne.mockReturnValue(exec(chatDoc(FILE_ID)));

      await expectApiError(
        service.createUploadUrl(CHAT_ID.toHexString(), UPLOAD),
        ErrorCode.ChatAlreadyHasFile,
        409,
      );
      expect(filesService.createUpload).not.toHaveBeenCalled();
    });

    it('replaces a file that is still uploading and discards the old one', async () => {
      const { service, chatModel, filesService } = setup();
      const oldFileId = new Types.ObjectId();
      chatModel.findOne.mockReturnValue(exec(chatDoc(oldFileId)));
      filesService.findSummary.mockResolvedValue({
        ...PROCESSING_FILE,
        id: oldFileId.toHexString(),
        status: FileStatus.Uploading,
      });
      chatModel.findOneAndUpdate.mockReturnValue(exec(chatDoc(FILE_ID)));

      const result = await service.createUploadUrl(CHAT_ID.toHexString(), UPLOAD);

      expect(result.fileId).toBe(FILE_ID.toHexString());
      expect(chatModel.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: CHAT_ID, userId: 'user-1', fileId: oldFileId },
        { $set: { fileId: FILE_ID, title: 'report.pdf' } },
      );
      expect(filesService.discardUpload).toHaveBeenCalledWith(oldFileId.toHexString());
    });

    it('removes its file when a concurrent upload attached first', async () => {
      const { service, chatModel, filesService } = setup();
      chatModel.findOne.mockReturnValue(exec(chatDoc(null)));
      chatModel.findOneAndUpdate.mockReturnValue(exec(null));

      await expectApiError(
        service.createUploadUrl(CHAT_ID.toHexString(), UPLOAD),
        ErrorCode.ChatAlreadyHasFile,
        409,
      );
      expect(filesService.discardUpload).toHaveBeenCalledWith(FILE_ID.toHexString());
    });
  });

  describe('confirmUpload', () => {
    it('confirms the file, saves the trimmed question as pending, then enqueues ingest', async () => {
      const { service, chatModel, filesService, messagesService } = setup();
      chatModel.findOne.mockReturnValue(exec(chatDoc(FILE_ID, 'report.pdf')));

      const detail = await service.confirmUpload(CHAT_ID.toHexString(), {
        fileId: FILE_ID.toHexString(),
        question: '  What is it about?  ',
      });

      expect(detail.file?.status).toBe(FileStatus.Processing);
      expect(messagesService.createPendingQuestion).toHaveBeenCalledWith(
        CHAT_ID.toHexString(),
        'What is it about?',
      );
      const confirmOrder = filesService.confirmUpload.mock.invocationCallOrder[0];
      const questionOrder = messagesService.createPendingQuestion.mock.invocationCallOrder[0];
      const enqueueOrder = filesService.enqueueIngest.mock.invocationCallOrder[0];
      expect(confirmOrder).toBeLessThan(questionOrder);
      expect(questionOrder).toBeLessThan(enqueueOrder);
    });

    it('does not save a message when there is no question', async () => {
      const { service, chatModel, filesService, messagesService } = setup();
      chatModel.findOne.mockReturnValue(exec(chatDoc(FILE_ID)));

      await service.confirmUpload(CHAT_ID.toHexString(), {
        fileId: FILE_ID.toHexString(),
        question: '  ',
      });

      expect(messagesService.createPendingQuestion).not.toHaveBeenCalled();
      expect(filesService.enqueueIngest).toHaveBeenCalledWith(FILE_ID.toHexString());
    });

    it('rejects a file that does not belong to the chat', async () => {
      const { service, chatModel, filesService } = setup();
      chatModel.findOne.mockReturnValue(exec(chatDoc(FILE_ID)));

      await expectApiError(
        service.confirmUpload(CHAT_ID.toHexString(), {
          fileId: new Types.ObjectId().toHexString(),
        }),
        ErrorCode.NotFound,
        404,
      );
      expect(filesService.confirmUpload).not.toHaveBeenCalled();
    });
  });
});
