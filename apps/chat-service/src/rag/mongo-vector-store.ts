import { Chunk } from '@app/db';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import {
  INDEX_SYNC_MAX_ATTEMPTS,
  INDEX_SYNC_RETRY_DELAY_MS,
  VECTOR_CANDIDATES_PER_RESULT,
  VECTOR_INDEX_NAME,
  VECTOR_SIMILARITY,
} from './rag.constants.js';
import type { ScoredChunk, VectorStore } from './vector-store.js';

interface SearchRow {
  _id: Types.ObjectId;
  text: string;
  page: number;
  startLine: number;
  endLine: number;
  score: number;
}

/** Atlas Vector Search over the `chunks` collection. */
@Injectable()
export class MongoVectorStore implements VectorStore, OnModuleInit {
  private readonly logger = new Logger(MongoVectorStore.name);
  private readonly dimensions: number;

  constructor(
    @InjectModel(Chunk.name) private readonly chunkModel: Model<Chunk>,
    config: ConfigService,
  ) {
    this.dimensions = config.getOrThrow<number>('EMBEDDING_DIMENSIONS');
  }

  async onModuleInit(): Promise<void> {
    await this.ensureIndex();
  }

  /** Creates the vector index if it is missing. Building it is asynchronous on the server. */
  async ensureIndex(): Promise<void> {
    // A search index can only be created on an existing collection.
    await this.chunkModel.createCollection();
    const indexes = await this.chunkModel.listSearchIndexes();
    if (indexes.some((index) => index.name === VECTOR_INDEX_NAME)) {
      this.logger.log(`Vector index "${VECTOR_INDEX_NAME}" exists`);
      return;
    }
    await this.chunkModel.createSearchIndex({
      name: VECTOR_INDEX_NAME,
      type: 'vectorSearch',
      definition: {
        fields: [
          {
            type: 'vector',
            path: 'embedding',
            numDimensions: this.dimensions,
            similarity: VECTOR_SIMILARITY,
          },
          { type: 'filter', path: 'fileId' },
        ],
      },
    });
    this.logger.log(`Created vector index "${VECTOR_INDEX_NAME}" (${this.dimensions} dims)`);
  }

  /** Waits for the index to catch up when the file has chunks the index can't see yet. */
  async search(
    fileId: string,
    queryVector: readonly number[],
    limit: number,
  ): Promise<ScoredChunk[]> {
    for (let attempt = 1; ; attempt += 1) {
      const results = await this.searchOnce(fileId, queryVector, limit);
      if (results.length > 0) return results;
      const hasChunks = await this.chunkModel.exists({ fileId: new Types.ObjectId(fileId) }).exec();
      if (!hasChunks) return results;
      if (attempt >= INDEX_SYNC_MAX_ATTEMPTS) {
        throw new Error(`Vector index has not caught up with the chunks of file ${fileId}`);
      }
      this.logger.log(`Vector index not caught up yet fileId=${fileId} attempt=${attempt}`);
      await wait(INDEX_SYNC_RETRY_DELAY_MS);
    }
  }

  private async searchOnce(
    fileId: string,
    queryVector: readonly number[],
    limit: number,
  ): Promise<ScoredChunk[]> {
    const rows = await this.chunkModel.aggregate<SearchRow>([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: 'embedding',
          queryVector: [...queryVector],
          numCandidates: limit * VECTOR_CANDIDATES_PER_RESULT,
          limit,
          filter: { fileId: new Types.ObjectId(fileId) },
        },
      },
      {
        $project: {
          text: 1,
          page: 1,
          startLine: 1,
          endLine: 1,
          score: { $meta: 'vectorSearchScore' },
        },
      },
    ]);
    return rows.map((row) => ({
      chunkId: row._id.toHexString(),
      text: row.text,
      page: row.page,
      startLine: row.startLine,
      endLine: row.endLine,
      score: row.score,
    }));
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
