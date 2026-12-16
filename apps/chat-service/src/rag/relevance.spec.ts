import { hasRelevantSource } from './relevance.js';
import { scoredChunk } from './test-sources.js';

describe('hasRelevantSource', () => {
  it('is false when nothing was retrieved', () => {
    expect(hasRelevantSource([], 0)).toBe(false);
  });

  it('is false when every score is below the threshold', () => {
    expect(hasRelevantSource([scoredChunk({ score: 0.6 }), scoredChunk({ score: 0.5 })], 0.7)).toBe(
      false,
    );
  });

  it('is true when one score reaches the threshold', () => {
    expect(hasRelevantSource([scoredChunk({ score: 0.5 }), scoredChunk({ score: 0.7 })], 0.7)).toBe(
      true,
    );
  });

  it('lets any retrieved chunk through with a threshold of 0', () => {
    expect(hasRelevantSource([scoredChunk({ score: 0.01 })], 0)).toBe(true);
  });
});
