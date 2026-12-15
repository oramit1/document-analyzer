export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');

export interface EmbeddingProvider {
  /** Stored on files and chunks: changing it means re-embedding everything. */
  readonly model: string;
  readonly dimensions: number;
  /** One vector per text, same order, each of length `dimensions`. */
  embedDocuments(texts: readonly string[]): Promise<number[][]>;
}
