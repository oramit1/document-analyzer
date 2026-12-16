import type { Citation } from '@app/shared';

/** "p. 3, lines 10–24" (or "line 10" for a single line). */
export function citationLabel(citation: Citation): string {
  const lines =
    citation.startLine === citation.endLine
      ? `line ${citation.startLine}`
      : `lines ${citation.startLine}–${citation.endLine}`;
  return `p. ${citation.page}, ${lines}`;
}
