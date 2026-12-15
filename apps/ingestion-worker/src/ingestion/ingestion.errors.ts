/** A failure that retrying cannot fix (missing file, PDF without text). */
export class PermanentIngestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermanentIngestError';
  }
}

/** Shown on the file when the failure is not a PermanentIngestError. */
export const GENERIC_FAILURE_MESSAGE = 'The file could not be processed. Please try again later.';
export const NO_TEXT_MESSAGE =
  'No text was found in this PDF. Scanned or image-only PDFs are not supported.';
