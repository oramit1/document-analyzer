import { Chunk, ChunkSchema, File, FileSchema, Message, MessageSchema } from '@app/db';
import { INGEST_QUEUE } from '@app/shared';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { EMBEDDING_PROVIDER } from '../embedding/embedding-provider.js';
import { GeminiEmbeddingProvider } from '../embedding/gemini-embedding-provider.js';
import { PDF_PARSER } from '../parsing/pdf-parser.js';
import { PdfJsParser } from '../parsing/pdfjs-parser.js';
import { StorageModule } from '../storage/storage.module.js';
import { IngestProcessor } from './ingest.processor.js';
import { IngestionService } from './ingestion.service.js';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.getOrThrow<string>('REDIS_URL') },
      }),
    }),
    BullModule.registerQueue({ name: INGEST_QUEUE }),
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
    IngestionService,
    IngestProcessor,
  ],
})
export class IngestionModule {}
