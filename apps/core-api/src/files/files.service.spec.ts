import { ErrorCode, FileStatus, INGEST_QUEUE, type IngestJobPayload } from '@app/shared';
import { HttpException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { Types, type Model } from 'mongoose';
import type { StoredObjectInfo } from '../storage/object-storage.js';
import { FilesService } from './files.service.js';
import type { File } from './schemas/file.schema.js';

const CHAT_ID = new Types.ObjectId().toHexString();
const FILE_ID = new Types.ObjectId().toHexString();
const PDF_SIZE = 2048;

function config(values: Record<string, unknown>): ConfigService {
  return { getOrThrow: (key: string) => values[key] } as unknown as ConfigService;
}

function exec<T>(value: T) {
  return { exec: vi.fn(() => Promise.resolve(value)) };
}

function fileDoc(status: FileStatus) {
  return {
    id: FILE_ID,
    s3Key: `files/${FILE_ID}.pdf`,
    originalName: 'report.pdf',
    sizeBytes: PDF_SIZE,
    status,
    error: null,
  };
}

function setup() {
  const fileModel = {
    create: vi.fn((doc: unknown) => Promise.resolve(doc)),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    findOneAndDelete: vi.fn(),
  };
  const storage = {
    createUploadUrl: vi.fn(() => Promise.resolve('https://s3.local/signed')),
    getObjectInfo: vi.fn<(key: string) => Promise<StoredObjectInfo | null>>(),
    deleteObject: vi.fn(() => Promise.resolve()),
  };
  const queue = { add: vi.fn(() => Promise.resolve({ id: FILE_ID })) };
  const service = new FilesService(
    fileModel as unknown as Model<File>,
    storage,
    queue as unknown as Queue<IngestJobPayload>,
    config({ DEFAULT_USER_ID: 'user-1', MAX_FILE_SIZE_MB: 1 }),
  );
  return { service, fileModel, storage, queue };
}

async function expectApiError(promise: Promise<unknown>, code: ErrorCode, status: number) {
  const error: unknown = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(HttpException);
  const httpError = error as HttpException;
  expect(httpError.getStatus()).toBe(status);
  expect(httpError.getResponse()).toMatchObject({ code });
}

describe('FilesService', () => {
  describe('createUpload', () => {
    it('creates an uploading file and a presigned URL for files/<fileId>.pdf', async () => {
      const { service, fileModel, storage } = setup();

      const result = await service.createUpload(CHAT_ID, {
        originalName: 'report.pdf',
        sizeBytes: PDF_SIZE,
        contentType: 'application/pdf',
      });

      expect(result.uploadUrl).toBe('https://s3.local/signed');
      expect(fileModel.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          s3Key: `files/${result.fileId}.pdf`,
          originalName: 'report.pdf',
          sizeBytes: PDF_SIZE,
          status: FileStatus.Uploading,
        }),
      );
      expect(storage.createUploadUrl).toHaveBeenCalledWith({
        key: `files/${result.fileId}.pdf`,
        contentType: 'application/pdf',
        contentLength: PDF_SIZE,
        expiresInSeconds: 300,
      });
    });

    it('rejects files that are not PDFs', async () => {
      const { service, fileModel } = setup();

      await expectApiError(
        service.createUpload(CHAT_ID, {
          originalName: 'a.txt',
          sizeBytes: 10,
          contentType: 'text/plain',
        }),
        ErrorCode.UnsupportedFileType,
        400,
      );
      expect(fileModel.create).not.toHaveBeenCalled();
    });

    it('rejects files over MAX_FILE_SIZE_MB', async () => {
      const { service, fileModel } = setup();

      await expectApiError(
        service.createUpload(CHAT_ID, {
          originalName: 'big.pdf',
          sizeBytes: 1024 * 1024 + 1,
          contentType: 'application/pdf',
        }),
        ErrorCode.FileTooLarge,
        400,
      );
      expect(fileModel.create).not.toHaveBeenCalled();
    });
  });

  describe('confirmUpload', () => {
    it('moves an uploaded file to processing', async () => {
      const { service, fileModel, storage } = setup();
      fileModel.findOne.mockReturnValue(exec(fileDoc(FileStatus.Uploading)));
      storage.getObjectInfo.mockResolvedValue({
        sizeBytes: PDF_SIZE,
        contentType: 'application/pdf',
      });
      fileModel.findOneAndUpdate.mockReturnValue(exec(fileDoc(FileStatus.Processing)));

      const result = await service.confirmUpload(CHAT_ID, FILE_ID);

      expect(result.status).toBe(FileStatus.Processing);
      expect(fileModel.findOneAndUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ status: FileStatus.Uploading }),
        { $set: { status: FileStatus.Processing } },
        { new: true },
      );
    });

    it('rejects when the object is not in S3', async () => {
      const { service, fileModel, storage } = setup();
      fileModel.findOne.mockReturnValue(exec(fileDoc(FileStatus.Uploading)));
      storage.getObjectInfo.mockResolvedValue(null);

      await expectApiError(service.confirmUpload(CHAT_ID, FILE_ID), ErrorCode.UploadMissing, 400);
      expect(fileModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('rejects when the stored object does not match the requested upload', async () => {
      const { service, fileModel, storage } = setup();
      fileModel.findOne.mockReturnValue(exec(fileDoc(FileStatus.Uploading)));
      storage.getObjectInfo.mockResolvedValue({ sizeBytes: 1, contentType: 'application/pdf' });

      await expectApiError(service.confirmUpload(CHAT_ID, FILE_ID), ErrorCode.UploadMismatch, 400);
    });

    it('rejects a file that is no longer uploading', async () => {
      const { service, fileModel, storage } = setup();
      fileModel.findOne.mockReturnValue(exec(fileDoc(FileStatus.Processing)));

      await expectApiError(
        service.confirmUpload(CHAT_ID, FILE_ID),
        ErrorCode.InvalidFileState,
        409,
      );
      expect(storage.getObjectInfo).not.toHaveBeenCalled();
    });

    it('rejects when a concurrent confirm already moved the file', async () => {
      const { service, fileModel, storage } = setup();
      fileModel.findOne.mockReturnValue(exec(fileDoc(FileStatus.Uploading)));
      storage.getObjectInfo.mockResolvedValue({
        sizeBytes: PDF_SIZE,
        contentType: 'application/pdf',
      });
      fileModel.findOneAndUpdate.mockReturnValue(exec(null));

      await expectApiError(
        service.confirmUpload(CHAT_ID, FILE_ID),
        ErrorCode.InvalidFileState,
        409,
      );
    });

    it('rejects an unknown file', async () => {
      const { service, fileModel } = setup();
      fileModel.findOne.mockReturnValue(exec(null));

      await expectApiError(service.confirmUpload(CHAT_ID, FILE_ID), ErrorCode.NotFound, 404);
    });
  });

  describe('discardUpload', () => {
    it('deletes an unconfirmed file and its S3 object', async () => {
      const { service, fileModel, storage } = setup();
      fileModel.findOneAndDelete.mockReturnValue(exec(fileDoc(FileStatus.Uploading)));

      await expect(service.discardUpload(FILE_ID)).resolves.toBe(true);

      expect(fileModel.findOneAndDelete).toHaveBeenCalledWith(
        expect.objectContaining({ status: FileStatus.Uploading }),
      );
      expect(storage.deleteObject).toHaveBeenCalledWith(`files/${FILE_ID}.pdf`);
    });

    it('leaves files past uploading alone', async () => {
      const { service, fileModel, storage } = setup();
      fileModel.findOneAndDelete.mockReturnValue(exec(null));

      await expect(service.discardUpload(FILE_ID)).resolves.toBe(false);
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });
  });

  describe('enqueueIngest', () => {
    it('adds an ingest job keyed by fileId', async () => {
      const { service, queue } = setup();

      await service.enqueueIngest(FILE_ID);

      expect(queue.add).toHaveBeenCalledWith(INGEST_QUEUE, { fileId: FILE_ID }, { jobId: FILE_ID });
    });
  });
});
