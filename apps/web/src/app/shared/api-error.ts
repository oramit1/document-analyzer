import { HttpErrorResponse } from '@angular/common/http';
import type { ApiError } from '@app/shared';

const FALLBACK_MESSAGE = 'Something went wrong. Please try again.';
const OFFLINE_MESSAGE = 'Cannot reach the server. Check that it is running.';

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof value.message === 'string' &&
    'code' in value
  );
}

/** Turns any failure into a message that can be shown to the user. */
export function toErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return FALLBACK_MESSAGE;
  if (isApiError(error.error)) return error.error.message;
  if (error.status === 0) return OFFLINE_MESSAGE;
  return FALLBACK_MESSAGE;
}
