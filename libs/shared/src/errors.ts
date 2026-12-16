export enum ErrorCode {
  ValidationFailed = 'VALIDATION_FAILED',
  NotFound = 'NOT_FOUND',
  ChatAlreadyHasFile = 'CHAT_ALREADY_HAS_FILE',
  UnsupportedFileType = 'UNSUPPORTED_FILE_TYPE',
  FileTooLarge = 'FILE_TOO_LARGE',
  UploadMissing = 'UPLOAD_MISSING',
  UploadMismatch = 'UPLOAD_MISMATCH',
  InvalidFileState = 'INVALID_FILE_STATE',
  AnswerFailed = 'ANSWER_FAILED',
  InternalError = 'INTERNAL_ERROR',
}

export interface ApiError {
  code: ErrorCode;
  message: string;
}
