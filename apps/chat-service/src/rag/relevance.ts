import type { ScoredChunk } from './vector-store.js';

/** False when nothing reaches the threshold: the answer is then "I don't know" without the LLM. */
export function hasRelevantSource(sources: readonly ScoredChunk[], minScore: number): boolean {
  return sources.some((source) => source.score >= minScore);
}
