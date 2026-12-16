import type { ScoredChunk } from './vector-store.js';

/** Builds retrieval results for specs. */
export function scoredChunk(overrides: Partial<ScoredChunk> = {}): ScoredChunk {
  return {
    chunkId: '64b000000000000000000001',
    text: 'The warranty lasts two years.',
    page: 1,
    startLine: 1,
    endLine: 3,
    score: 0.9,
    ...overrides,
  };
}
