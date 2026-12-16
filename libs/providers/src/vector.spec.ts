import { describe, expect, it } from 'vitest';
import { normalize } from './vector.ts';

describe('normalize', () => {
  it('scales a vector to unit length', () => {
    const result = normalize([3, 4]);

    expect(result[0]).toBeCloseTo(0.6);
    expect(result[1]).toBeCloseTo(0.8);
    expect(Math.hypot(...result)).toBeCloseTo(1);
  });

  it('leaves a zero vector unchanged', () => {
    expect(normalize([0, 0])).toEqual([0, 0]);
  });
});
