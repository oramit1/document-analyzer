import {
  FileStatus,
  INGEST_QUEUE,
  PDF_CONTENT_TYPE,
  fileS3Key,
  type FileSummary,
  type IngestJobPayload,
  type UploadUrlRequest,
  type UploadUrlResponse,
} from '@app/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Queue } from 'bullmq';
import { Types, type Model } from 'mongoose';
import {
  fileNotFound,
  fileTooLarge,
  invalidFileState,
  unsupportedFileType,
  uploadMismatch,
  uploadMissing,
} from '../common/api-errors.js';
import { defaultUserId } from '../common/user-id.js';
import { OBJECT_STORAGE, type ObjectStorage } from '../storage/object-storage.js';
import { toFileSummary } from './file.mapper.js';
import { BYTES_PER_MB, UPLOAD_URL_EXPIRES_IN_SECONDS } from './files.constants.js';
import { File } from './schemas/file.schema.js';

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  private readonly userId: string;
  private readonly maxFileSizeMb: number;

  constructor(
    @InjectModel(File.name) private readonly fileModel: Model<File>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @InjectQueue(INGEST_QUEUE) private readonly ingestQueue: Queue<IngestJobPayload>,
    config: ConfigService,
  ) {
    this.userId = defaultUserId(config);
    this.maxFileSizeMb = config.getOrThrow<number>('MAX_FILE_SIZE_MB');
  }

  /** Creates the file record (status `uploading`) and a presigned PUT URL for it. */
  async createUpload(chatId: string, request: UploadUrlRequest): Promise<UploadUrlResponse> {
    if (request.contentType !== PDF_CONTENT_TYPE) throw unsupportedFileType();
    if (request.sizeBytes > this.maxFileSizeMb * BYTES_PER_MB) {
      throw fileTooLarge(this.maxFileSizeMb);
    }

    const fileId = new Types.ObjectId();
    const s3Key = fileS3Key(fileId.toHexString());
    await this.fileModel.create({
      _id: fileId,
      userId: this.userId,
      chatId: new Types.ObjectId(chatId),
      s3Key,
      originalName: request.originalName,
      sizeBytes: request.sizeBytes,
      status: FileStatus.Uploading,
    });

    const uploadUrl = await this.storage.createUploadUrl({
      key: s3Key,
      contentType: PDF_CONTENT_TYPE,
      contentLength: request.sizeBytes,
      expiresInSeconds: UPLOAD_URL_EXPIRES_IN_SECONDS,
    });
    this.logger.log(`Upload URL created chatId=${chatId} fileId=${fileId.toHexString()}`);
    return { fileId: fileId.toHexString(), uploadUrl };
  }

  /**
   * Deletes a file that was never confirmed (record + any uploaded object).
   * Returns false, and deletes nothing, when the file is missing or past `uploading`.
   */
  async discardUpload(fileId: string): Promise<boolean> {
    const file = await this.fileModel
      .findOneAndDelete({
        _id: new Types.ObjectId(fileId),
        userId: this.userId,
        status: FileStatus.Uploading,
      })
      .exec();
    if (!file) return false;
    await this.storage.deleteObject(file.s3Key);
    this.logger.log(`Unconfirmed upload discarded fileId=${fileId}`);
    return true;
  }

  async findSummary(fileId: string): Promise<FileSummary | null> {
    const file = await this.fileModel
      .findOne({ _id: new Types.ObjectId(fileId), userId: this.userId })
      .exec();
    return file ? toFileSummary(file) : null;
  }

  /** Checks the object really is in S3 as requested, then moves the file to `processing`. */
  async confirmUpload(chatId: string, fileId: string): Promise<FileSummary> {
    const filter = {
      _id: new Types.ObjectId(fileId),
      chatId: new Types.ObjectId(chatId),
      userId: this.userId,
    };
    const file = await this.fileModel.findOne(filter).exec();
    if (!file) throw fileNotFound(fileId);
    if (file.status !== FileStatus.Uploading) throw invalidFileState();

    const stored = await this.storage.getObjectInfo(file.s3Key);
    if (!stored) throw uploadMissing();
    if (stored.sizeBytes !== file.sizeBytes || stored.contentType !== PDF_CONTENT_TYPE) {
      throw uploadMismatch();
    }

    // Conditional update: a concurrent confirm can't move the file twice.
    const updated = await this.fileModel
      .findOneAndUpdate(
        { ...filter, status: FileStatus.Uploading },
        { $set: { status: FileStatus.Processing } },
        { new: true },
      )
      .exec();
    if (!updated) throw invalidFileState();
    this.logger.log(`Upload confirmed chatId=${chatId} fileId=${fileId}`);
    return toFileSummary(updated);
  }

  async enqueueIngest(fileId: string): Promise<void> {
    // jobId = fileId, so a repeated enqueue for the same file is a no-op while the job exists.
    const job = await this.ingestQueue.add(INGEST_QUEUE, { fileId }, { jobId: fileId });
    this.logger.log(`Enqueued ${INGEST_QUEUE} job jobId=${job.id ?? fileId} fileId=${fileId}`);
  }
}
