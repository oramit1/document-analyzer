export interface NumberedLine {
  /** 1-based line number on its page. */
  lineNumber: number;
  text: string;
}

export interface PageLines {
  /** 1-based page number. */
  pageNumber: number;
  lines: NumberedLine[];
}

export interface ChunkOptions {
  targetTokens: number;
  overlapLines: number;
}

export interface TextChunk {
  chunkIndex: number;
  page: number;
  startLine: number;
  endLine: number;
  text: string;
}

/** Rough estimate used for chunk sizing (no tokenizer needed). */
export const CHARS_PER_TOKEN = 4;
const LINE_SEPARATOR = '\n';

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Splits pages into chunks of whole lines. A chunk never spans two pages, aims for
 * `targetTokens`, and repeats the last `overlapLines` lines of the previous chunk on its page.
 * A single line over the target becomes a chunk on its own. `chunkIndex` runs across pages.
 */
export function chunkPages(pages: readonly PageLines[], options: ChunkOptions): TextChunk[] {
  const chunks: TextChunk[] = [];
  for (const page of pages) {
    for (const lines of chunkPageLines(page.lines, options)) {
      chunks.push({
        chunkIndex: chunks.length,
        page: page.pageNumber,
        startLine: lines[0].lineNumber,
        endLine: lines[lines.length - 1].lineNumber,
        text: lines.map((line) => line.text).join(LINE_SEPARATOR),
      });
    }
  }
  return chunks;
}

function chunkPageLines(lines: readonly NumberedLine[], options: ChunkOptions): NumberedLine[][] {
  const groups: NumberedLine[][] = [];
  let start = 0;
  while (start < lines.length) {
    const end = findChunkEnd(lines, start, options.targetTokens);
    groups.push(lines.slice(start, end));
    if (end >= lines.length) break;
    // Always move forward, even when the overlap is as long as the chunk.
    start = Math.max(end - options.overlapLines, start + 1);
  }
  return groups;
}

/** Returns the exclusive end index of the chunk starting at `start`. */
function findChunkEnd(lines: readonly NumberedLine[], start: number, targetTokens: number): number {
  let end = start + 1;
  let chars = lines[start].text.length;
  while (end < lines.length) {
    const nextChars = chars + LINE_SEPARATOR.length + lines[end].text.length;
    if (Math.ceil(nextChars / CHARS_PER_TOKEN) > targetTokens) break;
    chars = nextChars;
    end += 1;
  }
  return end;
}
