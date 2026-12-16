import type { Citation } from '@app/shared';
import { citationLabel } from './citation-label';

const base: Citation = { ref: 1, chunkId: 'c', page: 3, startLine: 10, endLine: 24, snippet: '' };

describe('citationLabel', () => {
  it('shows the page and line range', () => {
    expect(citationLabel(base)).toBe('p. 3, lines 10–24');
  });

  it('shows a single line without a range', () => {
    expect(citationLabel({ ...base, endLine: 10 })).toBe('p. 3, line 10');
  });
});
