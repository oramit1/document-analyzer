export const VECTOR_STORE = Symbol('VECTOR_STORE');

/** A chunk returned by a vector search, best match first. */
export interface ScoredChunk {
  chunkId: string;
  text: string;
  page: number;
  startLine: number;
  endLine: number;
  /** Higher is more similar; for cosine it is in [0, 1]. */
  score: number;
}

export interface VectorStore {
  search(fileId: string, queryVector: readonly number[], limit: number): Promise<ScoredChunk[]>;
}
