import { ApiError } from '@google/genai';
import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMBEDDING_BATCH_SIZE,
  EmbeddingRateLimitError,
  GeminiEmbeddingProvider,
} from './gemini-embedding-provider.ts';

const embedContent = vi.fn();

vi.mock('@google/genai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@google/genai')>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = { embedContent };
    },
  };
});

const SETTINGS: Record<string, unknown> = {
  GEMINI_API_KEY: 'test-key',
  EMBEDDING_MODEL: 'gemini-embedding-001',
  EMBEDDING_DIMENSIONS: 2,
};
const config = { getOrThrow: (key: string) => SETTINGS[key] } as unknown as ConfigService;

/** Answers each request with one [3, 4] vector per input text. */
function answerWithVectors(): void {
  embedContent.mockImplementation(({ contents }: { contents: string[] }) =>
    Promise.resolve({ embeddings: contents.map(() => ({ values: [3, 4] })) }),
  );
}

describe('GeminiEmbeddingProvider', () => {
  let provider: GeminiEmbeddingProvider;

  beforeEach(() => {
    embedContent.mockReset();
    provider = new GeminiEmbeddingProvider(config);
  });

  it('embeds documents in batches with the document task type, normalized', async () => {
    answerWithVectors();
    const texts = Array.from({ length: EMBEDDING_BATCH_SIZE + 1 }, (_, index) => `text ${index}`);

    const vectors = await provider.embedDocuments(texts);

    expect(embedContent).toHaveBeenCalledTimes(2);
    expect(embedContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-embedding-001',
        config: { taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: 2 },
      }),
    );
    expect(vectors).toHaveLength(EMBEDDING_BATCH_SIZE + 1);
    expect(vectors[0]).toEqual([0.6, 0.8]);
  });

  it('embeds a question with the query task type and the same model settings', async () => {
    answerWithVectors();

    const vector = await provider.embedQuery('What is it about?');

    expect(embedContent).toHaveBeenCalledWith({
      model: 'gemini-embedding-001',
      contents: ['What is it about?'],
      config: { taskType: 'RETRIEVAL_QUERY', outputDimensionality: 2 },
    });
    expect(vector).toEqual([0.6, 0.8]);
  });

  it('rejects vectors with the wrong dimensions', async () => {
    embedContent.mockResolvedValue({ embeddings: [{ values: [1, 2, 3] }] });

    await expect(provider.embedQuery('question')).rejects.toThrow('Expected 2-dim embeddings');
  });

  it('turns a 429 into EmbeddingRateLimitError', async () => {
    embedContent.mockRejectedValue(new ApiError({ message: 'quota', status: 429 }));

    await expect(provider.embedQuery('question')).rejects.toBeInstanceOf(EmbeddingRateLimitError);
  });
});
