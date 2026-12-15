import { chunkPages, estimateTokens, type PageLines } from './chunker.js';

/** A line of exactly `tokens` estimated tokens (4 chars per token). */
function lineOf(tokens: number, label: string): string {
  return label.padEnd(tokens * 4 - 1, '.') + ' ';
}

function page(pageNumber: number, texts: string[]): PageLines {
  return { pageNumber, lines: texts.map((text, index) => ({ lineNumber: index + 1, text })) };
}

describe('estimateTokens', () => {
  it('counts about one token per 4 characters, rounding up', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
  });
});

describe('chunkPages', () => {
  it('keeps a short page in one chunk with its line range', () => {
    const chunks = chunkPages([page(1, ['alpha', 'beta', 'gamma'])], {
      targetTokens: 100,
      overlapLines: 1,
    });

    expect(chunks).toEqual([
      { chunkIndex: 0, page: 1, startLine: 1, endLine: 3, text: 'alpha\nbeta\ngamma' },
    ]);
  });

  it('splits on whole lines near the target size', () => {
    const lines = Array.from({ length: 6 }, (_, index) => lineOf(10, `L${index + 1}`));

    const chunks = chunkPages([page(1, lines)], { targetTokens: 25, overlapLines: 0 });

    expect(chunks.map((chunk) => [chunk.startLine, chunk.endLine])).toEqual([
      [1, 2],
      [3, 4],
      [5, 6],
    ]);
    for (const chunk of chunks) expect(estimateTokens(chunk.text)).toBeLessThanOrEqual(25);
  });

  it('repeats the overlap lines at the start of the next chunk', () => {
    const lines = Array.from({ length: 6 }, (_, index) => lineOf(10, `L${index + 1}`));

    const chunks = chunkPages([page(1, lines)], { targetTokens: 35, overlapLines: 1 });

    expect(chunks.map((chunk) => [chunk.startLine, chunk.endLine])).toEqual([
      [1, 3],
      [3, 5],
      [5, 6],
    ]);
  });

  it('never lets a chunk span two pages and numbers chunks across pages', () => {
    const chunks = chunkPages([page(1, ['a', 'b']), page(2, ['c', 'd'])], {
      targetTokens: 100,
      overlapLines: 3,
    });

    expect(chunks).toEqual([
      { chunkIndex: 0, page: 1, startLine: 1, endLine: 2, text: 'a\nb' },
      { chunkIndex: 1, page: 2, startLine: 1, endLine: 2, text: 'c\nd' },
    ]);
  });

  it('puts a line longer than the target in a chunk of its own', () => {
    const chunks = chunkPages([page(1, ['short', lineOf(50, 'LONG'), 'tail'])], {
      targetTokens: 10,
      overlapLines: 0,
    });

    expect(chunks.map((chunk) => [chunk.startLine, chunk.endLine])).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
  });

  it('still moves forward when the overlap is as long as a chunk', () => {
    const lines = Array.from({ length: 4 }, (_, index) => lineOf(10, `L${index + 1}`));

    const chunks = chunkPages([page(1, lines)], { targetTokens: 10, overlapLines: 5 });

    expect(chunks.map((chunk) => [chunk.startLine, chunk.endLine])).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ]);
  });

  it('keeps the original line numbers, which may skip after empty lines were dropped', () => {
    const pageWithGaps: PageLines = {
      pageNumber: 3,
      lines: [
        { lineNumber: 2, text: 'second' },
        { lineNumber: 5, text: 'fifth' },
      ],
    };

    const [chunk] = chunkPages([pageWithGaps], { targetTokens: 100, overlapLines: 0 });

    expect(chunk).toMatchObject({ page: 3, startLine: 2, endLine: 5 });
  });

  it('returns no chunks for pages without lines', () => {
    expect(chunkPages([page(1, [])], { targetTokens: 100, overlapLines: 1 })).toEqual([]);
  });
});
