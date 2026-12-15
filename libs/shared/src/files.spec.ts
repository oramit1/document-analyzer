import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileS3Key } from './files.ts';

await test('fileS3Key stores PDFs under files/<fileId>.pdf', () => {
  assert.equal(fileS3Key('abc123'), 'files/abc123.pdf');
});
