/**
 * Mirrors MAX_FILE_SIZE_MB from the root .env so oversized files are refused before a chat
 * is created. core-api stays the authority: keep both values in step.
 */
export const MAX_UPLOAD_SIZE_MB = 20;
export const BYTES_PER_MB = 1024 * 1024;
