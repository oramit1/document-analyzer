import { mapCitations, stripCitationMarkers, toSnippet } from './citation-mapper.js';
import { scoredChunk } from './test-sources.js';

describe('mapCitations', () => {
  const sources = [
    scoredChunk({ chunkId: 'a'.repeat(24), page: 1, startLine: 1, endLine: 4 }),
    scoredChunk({ chunkId: 'b'.repeat(24), page: 3, startLine: 10, endLine: 20 }),
    scoredChunk({ chunkId: 'c'.repeat(24), page: 5, startLine: 2, endLine: 9 }),
  ];

  it('maps each [n] to source n, in order of first use, without duplicates', () => {
    const citations = mapCitations('It lasts two years [2]. It covers parts [1][2].', sources);

    expect(citations).toEqual([
      expect.objectContaining({
        ref: 2,
        chunkId: 'b'.repeat(24),
        page: 3,
        startLine: 10,
        endLine: 20,
      }),
      expect.objectContaining({
        ref: 1,
        chunkId: 'a'.repeat(24),
        page: 1,
        startLine: 1,
        endLine: 4,
      }),
    ]);
  });

  it('reads grouped markers like [1, 3]', () => {
    const refs = mapCitations('Both say so [1, 3].', sources).map((citation) => citation.ref);

    expect(refs).toEqual([1, 3]);
  });

  it('drops markers with no matching source', () => {
    const refs = mapCitations('Made up [0] [4] [9], real [3].', sources).map(
      (citation) => citation.ref,
    );

    expect(refs).toEqual([3]);
  });

  it('returns no citations for an answer without markers', () => {
    expect(mapCitations("I don't know.", sources)).toEqual([]);
  });

  it('adds a snippet of the source text', () => {
    const [citation] = mapCitations('[1]', [scoredChunk({ text: 'Warranty:\n  two years.' })]);

    expect(citation.snippet).toBe('Warranty: two years.');
  });
});

describe('toSnippet', () => {
  it('keeps short text whole', () => {
    expect(toSnippet('short text', 20)).toBe('short text');
  });

  it('cuts long text at a word boundary and marks the cut', () => {
    expect(toSnippet('alpha beta gamma delta', 13)).toBe('alpha beta…');
  });
});

describe('stripCitationMarkers', () => {
  it('removes single and grouped markers with the space before them', () => {
    expect(stripCitationMarkers('Two years [1]. Parts [2][3], labour [1, 2].')).toBe(
      'Two years. Parts, labour.',
    );
  });
});
