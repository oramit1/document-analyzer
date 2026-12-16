import {
  Chat,
  ChatSchema,
  Chunk,
  ChunkSchema,
  File,
  FileSchema,
  Message,
  MessageSchema,
} from '@app/db';
import { EMBEDDING_PROVIDER, GeminiEmbeddingProvider } from '@app/providers';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ChatEventsPublisher } from '../events/chat-events.publisher.js';
import { RedisModule } from '../redis/redis.module.js';
import { GeminiLlmProvider } from './gemini-llm-provider.js';
import { LLM_PROVIDER } from './llm-provider.js';
import { MongoVectorStore } from './mongo-vector-store.js';
import { RagService } from './rag.service.js';
import { VECTOR_STORE } from './vector-store.js';

@Module({
  imports: [
    RedisModule,
    MongooseModule.forFeature([
      { name: Chat.name, schema: ChatSchema },
      { name: File.name, schema: FileSchema },
      { name: Message.name, schema: MessageSchema },
      { name: Chunk.name, schema: ChunkSchema },
    ]),
  ],
  providers: [
    { provide: EMBEDDING_PROVIDER, useClass: GeminiEmbeddingProvider },
    { provide: VECTOR_STORE, useClass: MongoVectorStore },
    { provide: LLM_PROVIDER, useClass: GeminiLlmProvider },
    ChatEventsPublisher,
    RagService,
  ],
  exports: [RagService],
})
export class RagModule {}
