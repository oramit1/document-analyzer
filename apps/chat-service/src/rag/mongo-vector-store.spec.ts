import type { Chunk } from '@app/db';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Types, type Model } from 'mongoose';
import { MongoVectorStore } from './mongo-vector-store.js';
import {
  INDEX_SYNC_MAX_ATTEMPTS,
  INDEX_SYNC_RETRY_DELAY_MS,
  VECTOR_INDEX_NAME,
} from './rag.constants.js';

const exec = <T>(value: T) => ({ exec: vi.fn(() => Promise.resolve(value)) });

function setup(existingIndexes: { name: string }[] = []) {
  const chunkId = new Types.ObjectId();
  const chunkModel = {
    exists: vi.fn(() => exec<{ _id: Types.ObjectId } | null>({ _id: chunkId })),
    createCollection: vi.fn(() => Promise.resolve()),
    listSearchIndexes: vi.fn(() => Promise.resolve(existingIndexes)),
    createSearchIndex: vi.fn(() => Promise.resolve(VECTOR_INDEX_NAME)),
    aggregate: vi.fn(() =>
      Promise.resolve([
        { _id: chunkId, text: 'Two years.', page: 3, startLine: 4, endLine: 6, score: 0.82 },
      ]),
    ),
  };
  const config = { getOrThrow: () => 768 } as unknown as ConfigService;
  const store = new MongoVectorStore(chunkModel as unknown as Model<Chunk>, config);
  return { store, chunkModel, chunkId };
}

const NOTHING: unknown[] = [];

describe('MongoVectorStore', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates the vector index with a fileId filter when it is missing', async () => {
    const { store, chunkModel } = setup();

    await store.ensureIndex();

    expect(chunkModel.createCollection).toHaveBeenCalled();
    expect(chunkModel.createSearchIndex).toHaveBeenCalledWith({
      name: VECTOR_INDEX_NAME,
      type: 'vectorSearch',
      definition: {
        fields: [
          { type: 'vector', path: 'embedding', numDimensions: 768, similarity: 'cosine' },
          { type: 'filter', path: 'fileId' },
        ],
      },
    });
  });

  it('leaves an existing index alone', async () => {
    const { store, chunkModel } = setup([{ name: VECTOR_INDEX_NAME }]);

    await store.ensureIndex();

    expect(chunkModel.createSearchIndex).not.toHaveBeenCalled();
  });

  it('searches only the given file and returns scored chunks', async () => {
    const { store, chunkModel, chunkId } = setup();
    const fileId = new Types.ObjectId();

    const results = await store.search(fileId.toHexString(), [0.6, 0.8], 5);

    expect(chunkModel.aggregate).toHaveBeenCalledWith([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: 'embedding',
          queryVector: [0.6, 0.8],
          numCandidates: 100,
          limit: 5,
          filter: { fileId },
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
    expect(chunkModel.exists).not.toHaveBeenCalled();
    expect(results).toEqual([
      {
        chunkId: chunkId.toHexString(),
        text: 'Two years.',
        page: 3,
        startLine: 4,
        endLine: 6,
        score: 0.82,
      },
    ]);
  });

  describe('while the index catches up with new chunks', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('retries an empty search while the file has chunks', async () => {
      const { store, chunkModel } = setup();
      chunkModel.aggregate.mockResolvedValueOnce(NOTHING as never);

      const search = store.search(new Types.ObjectId().toHexString(), [1, 0], 5);
      await vi.advanceTimersByTimeAsync(INDEX_SYNC_RETRY_DELAY_MS);

      await expect(search).resolves.toHaveLength(1);
      expect(chunkModel.aggregate).toHaveBeenCalledTimes(2);
    });

    it('returns no results at once when the file has no chunks', async () => {
      const { store, chunkModel } = setup();
      chunkModel.aggregate.mockResolvedValue(NOTHING as never);
      chunkModel.exists.mockReturnValue(exec(null));

      await expect(store.search(new Types.ObjectId().toHexString(), [1, 0], 5)).resolves.toEqual(
        [],
      );
      expect(chunkModel.aggregate).toHaveBeenCalledTimes(1);
    });

    it('gives up after the last attempt', async () => {
      const { store, chunkModel } = setup();
      chunkModel.aggregate.mockResolvedValue(NOTHING as never);

      const search = store.search(new Types.ObjectId().toHexString(), [1, 0], 5);
      const outcome = expect(search).rejects.toThrow('Vector index has not caught up');
      await vi.advanceTimersByTimeAsync(INDEX_SYNC_RETRY_DELAY_MS * INDEX_SYNC_MAX_ATTEMPTS);

      await outcome;
      expect(chunkModel.aggregate).toHaveBeenCalledTimes(INDEX_SYNC_MAX_ATTEMPTS);
    });
  });
});
