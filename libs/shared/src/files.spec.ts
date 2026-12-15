import { describe, expect, it } from 'vitest';
import { fileS3Key } from './files.ts';

describe('fileS3Key', () => {
  it('stores PDFs under files/<fileId>.pdf', () => {
    expect(fileS3Key('abc123')).toBe('files/abc123.pdf');
  });
});
