import { Chunk, ChunkSchema, File, FileSchema, Message, MessageSchema } from '@app/db';
import { ANSWER_QUEUE, INGEST_QUEUE } from '@app/shared';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ChatEventsPublisher } from '../events/chat-events.publisher.js';
import { RedisModule } from '../redis/redis.module.js';
import { EMBEDDING_PROVIDER } from '../embedding/embedding-provider.js';
import { GeminiEmbeddingProvider } from '../embedding/gemini-embedding-provider.js';
import { PDF_PARSER } from '../parsing/pdf-parser.js';
import { PdfJsParser } from '../parsing/pdfjs-parser.js';
import { StorageModule } from '../storage/storage.module.js';
import { IngestProcessor } from './ingest.processor.js';
import { IngestionService } from './ingestion.service.js';
import { ANSWER_JOB_ATTEMPTS, ANSWER_JOB_BACKOFF_MS } from './queue.constants.js';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.getOrThrow<string>('REDIS_URL') },
      }),
    }),
    BullModule.registerQueue(
      { name: INGEST_QUEUE },
      {
        name: ANSWER_QUEUE,
        defaultJobOptions: {
          attempts: ANSWER_JOB_ATTEMPTS,
          backoff: { type: 'exponential', delay: ANSWER_JOB_BACKOFF_MS },
          removeOnComplete: true,
          removeOnFail: false,
        },
      },
    ),
    RedisModule,
    MongooseModule.forFeature([
      { name: File.name, schema: FileSchema },
      { name: Chunk.name, schema: ChunkSchema },
      { name: Message.name, schema: MessageSchema },
    ]),
    StorageModule,
  ],
  providers: [
    { provide: PDF_PARSER, useClass: PdfJsParser },
    { provide: EMBEDDING_PROVIDER, useClass: GeminiEmbeddingProvider },
    ChatEventsPublisher,
    IngestionService,
    IngestProcessor,
  ],
})
export class IngestionModule {}
