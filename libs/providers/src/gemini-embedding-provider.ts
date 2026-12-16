import { ApiError, GoogleGenAI } from '@google/genai';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmbeddingProvider } from './embedding-provider.ts';
import { normalize } from './vector.ts';

// Asymmetric retrieval: documents and questions use matching task types.
const DOCUMENT_TASK_TYPE = 'RETRIEVAL_DOCUMENT';
const QUERY_TASK_TYPE = 'RETRIEVAL_QUERY';
const HTTP_TOO_MANY_REQUESTS = 429;
// Google's embedding docs give no per-request limit for gemini-embedding-001; stay well below
// the 100 that batchEmbedContents has historically allowed.
export const EMBEDDING_BATCH_SIZE = 50;

export class EmbeddingRateLimitError extends Error {
  constructor() {
    super('Embedding API rate limit reached (429)');
    this.name = 'EmbeddingRateLimitError';
  }
}

@Injectable()
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  private readonly logger = new Logger(GeminiEmbeddingProvider.name);
  private readonly client: GoogleGenAI;
  readonly model: string;
  readonly dimensions: number;

  constructor(config: ConfigService) {
    this.client = new GoogleGenAI({ apiKey: config.getOrThrow<string>('GEMINI_API_KEY') });
    this.model = config.getOrThrow<string>('EMBEDDING_MODEL');
    this.dimensions = config.getOrThrow<number>('EMBEDDING_DIMENSIONS');
  }

  async embedDocuments(texts: readonly string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    // Sequential on purpose: free-tier quotas are per minute.
    for (let start = 0; start < texts.length; start += EMBEDDING_BATCH_SIZE) {
      const batch = texts.slice(start, start + EMBEDDING_BATCH_SIZE);
      vectors.push(...(await this.embedBatch(batch, DOCUMENT_TASK_TYPE)));
    }
    return vectors;
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.embedBatch([text], QUERY_TASK_TYPE);
    return vector;
  }

  private async embedBatch(batch: readonly string[], taskType: string): Promise<number[][]> {
    try {
      const response = await this.client.models.embedContent({
        model: this.model,
        contents: [...batch],
        config: { taskType, outputDimensionality: this.dimensions },
      });
      const vectors = (response.embeddings ?? []).map((embedding) => embedding.values ?? []);
      this.assertShape(vectors, batch.length);
      // gemini-embedding-001 only normalizes its full 3072-dim output; smaller ones need it here.
      return vectors.map(normalize);
    } catch (error) {
      if (error instanceof ApiError && error.status === HTTP_TOO_MANY_REQUESTS) {
        this.logger.warn(`Rate limited by the embedding API (batch of ${batch.length})`);
        throw new EmbeddingRateLimitError();
      }
      throw error;
    }
  }

  private assertShape(vectors: number[][], expectedCount: number): void {
    if (vectors.length !== expectedCount) {
      throw new Error(`Expected ${expectedCount} embeddings, got ${vectors.length}`);
    }
    const wrong = vectors.find((vector) => vector.length !== this.dimensions);
    if (wrong) {
      throw new Error(`Expected ${this.dimensions}-dim embeddings, got ${wrong.length}`);
    }
  }
}
