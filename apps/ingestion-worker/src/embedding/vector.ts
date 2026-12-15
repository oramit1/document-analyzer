/** Scales a vector to unit length (cosine similarity then equals the dot product). */
export function normalize(vector: readonly number[]): number[] {
  const length = Math.hypot(...vector);
  if (length === 0) return [...vector];
  return vector.map((value) => value / length);
}
