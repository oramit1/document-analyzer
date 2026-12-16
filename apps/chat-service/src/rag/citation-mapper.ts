import type { Citation } from '@app/shared';
import { SNIPPET_MAX_CHARS } from './rag.constants.js';
import type { ScoredChunk } from './vector-store.js';

// Matches [1] and grouped markers like [1, 3].
const MARKER_PATTERN = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

/** Maps the `[n]` markers of an answer to their sources, in order of first use. */
export function mapCitations(answer: string, sources: readonly ScoredChunk[]): Citation[] {
  const refs = new Set<number>();
  for (const match of answer.matchAll(MARKER_PATTERN)) {
    for (const value of match[1].split(',')) refs.add(Number(value.trim()));
  }
  const citations: Citation[] = [];
  for (const ref of refs) {
    // Markers without a matching source (made up by the model) are dropped.
    const source = sources[ref - 1];
    if (!source) continue;
    citations.push({
      ref,
      chunkId: source.chunkId,
      page: source.page,
      startLine: source.startLine,
      endLine: source.endLine,
      snippet: toSnippet(source.text),
    });
  }
  return citations;
}

/** Removes `[n]` markers (and the space before them): they point at sources of an earlier prompt. */
export function stripCitationMarkers(text: string): string {
  return text.replace(new RegExp(`\\s*${MARKER_PATTERN.source}`, 'g'), '');
}

export function toSnippet(text: string, maxChars = SNIPPET_MAX_CHARS): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= maxChars) return flat;
  const cut = flat.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
