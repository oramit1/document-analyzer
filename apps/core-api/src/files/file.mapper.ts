import type { FileSummary } from '@app/shared';
import type { FileDocument } from './schemas/file.schema.js';

export function toFileSummary(file: FileDocument): FileSummary {
  return {
    id: file.id,
    originalName: file.originalName,
    sizeBytes: file.sizeBytes,
    status: file.status,
    error: file.error,
  };
}
