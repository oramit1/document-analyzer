import { Chunk, File, Message } from '@app/db';
import {
  ANSWER_QUEUE,
  FileStatus,
  MessageRole,
  MessageStatus,
  SseEventType,
  type AnswerJobPayload,
} from '@app/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Queue } from 'bullmq';
import { Types, type Model } from 'mongoose';
import { chunkPages, type ChunkOptions } from '../chunking/chunker.js';
import { ChatEventsPublisher } from '../events/chat-events.publisher.js';
import { EMBEDDING_PROVIDER, type EmbeddingProvider } from '../embedding/embedding-provider.js';
import { PDF_PARSER, type PdfParser } from '../parsing/pdf-parser.js';
import { OBJECT_STORAGE, type ObjectStorage } from '../storage/object-storage.js';
import { NO_TEXT_MESSAGE, PermanentIngestError } from './ingestion.errors.js';

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);
  private readonly chunkOptions: ChunkOptions;

  constructor(
    @InjectModel(File.name) private readonly fileModel: Model<File>,
    @InjectModel(Chunk.name) private readonly chunkModel: Model<Chunk>,
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(PDF_PARSER) private readonly parser: PdfParser,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
    @InjectQueue(ANSWER_QUEUE) private readonly answerQueue: Queue<AnswerJobPayload>,
    private readonly events: ChatEventsPublisher,
    config: ConfigService,
  ) {
    this.chunkOptions = {
      targetTokens: config.getOrThrow<number>('CHUNK_TARGET_TOKENS'),
      overlapLines: config.getOrThrow<number>('CHUNK_OVERLAP_LINES'),
    };
  }

  /**
   * download → parse → chunk → embed → store → `ready` → publish → hand pending questions to
   * answering. Safe to run again for the same file.
   */
  async ingest(fileId: string): Promise<void> {
    const file = await this.fileModel.findById(new Types.ObjectId(fileId)).exec();
    if (!file) throw new PermanentIngestError(`File ${fileId} not found`);

    const pdf = await this.storage.getObject(file.s3Key);
    const parsed = await this.parser.parse(pdf);
    const chunks = chunkPages(parsed.pages, this.chunkOptions);
    if (chunks.length === 0) throw new PermanentIngestError(NO_TEXT_MESSAGE);
    this.logger.log(`Parsed fileId=${fileId} pages=${parsed.pageCount} chunks=${chunks.length}`);

    // Embed before touching stored chunks, so a failed attempt leaves the previous state intact.
    const vectors = await this.embeddings.embedDocuments(chunks.map((chunk) => chunk.text));

    await this.chunkModel.deleteMany({ fileId: file._id }).exec();
    await this.chunkModel.insertMany(
      chunks.map((chunk, index) => ({
        userId: file.userId,
        fileId: file._id,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
        page: chunk.page,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        embedding: vectors[index],
        embeddingModel: this.embeddings.model,
      })),
    );
    await this.fileModel
      .updateOne(
        { _id: file._id },
        {
          $set: {
            status: FileStatus.Ready,
            pageCount: parsed.pageCount,
            embeddingModel: this.embeddings.model,
            error: null,
          },
        },
      )
      .exec();
    this.logger.log(`File ready fileId=${fileId} chunks=${chunks.length}`);

    // Whoever changes the status in MongoDB publishes it (architecture A10).
    const chatId = file.chatId.toHexString();
    await this.events.publish(chatId, {
      type: SseEventType.Status,
      data: { fileStatus: FileStatus.Ready },
    });
    await this.enqueuePendingQuestions(chatId);
  }

  private async enqueuePendingQuestions(chatId: string): Promise<void> {
    const pending = await this.messageModel
      .find({
        chatId: new Types.ObjectId(chatId),
        role: MessageRole.User,
        status: MessageStatus.Pending,
      })
      .sort({ createdAt: 1 })
      .exec();
    for (const message of pending) {
      const messageId = message._id.toHexString();
      // jobId = messageId: a re-run of the ingest job can't queue the same question twice.
      await this.answerQueue.add(ANSWER_QUEUE, { chatId, messageId }, { jobId: messageId });
      this.logger.log(`Enqueued ${ANSWER_QUEUE} job chatId=${chatId} messageId=${messageId}`);
    }
  }

  /** Final failure: the file becomes `failed` and its chat's pending questions fail with it. */
  async markFailed(fileId: string, reason: string): Promise<void> {
    const file = await this.fileModel
      .findOneAndUpdate(
        { _id: new Types.ObjectId(fileId), status: { $ne: FileStatus.Ready } },
        { $set: { status: FileStatus.Failed, error: reason } },
      )
      .exec();
    if (!file) {
      this.logger.warn(`Not marking fileId=${fileId} failed: missing or already ready`);
      return;
    }
    const messages = await this.messageModel
      .updateMany(
        { chatId: file.chatId, role: MessageRole.User, status: MessageStatus.Pending },
        { $set: { status: MessageStatus.Failed } },
      )
      .exec();
    const chatId = file.chatId.toHexString();
    this.logger.warn(
      `File failed fileId=${fileId} chatId=${chatId} failedMessages=${messages.modifiedCount}`,
    );
    await this.events.publish(chatId, {
      type: SseEventType.Status,
      data: { fileStatus: FileStatus.Failed },
    });
  }
}
