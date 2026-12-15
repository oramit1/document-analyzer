import { HttpErrorResponse } from '@angular/common/http';
import { ErrorCode } from '@app/shared';
import { toErrorMessage } from './api-error';

describe('toErrorMessage', () => {
  it('uses the API error message', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { code: ErrorCode.FileTooLarge, message: 'The file is larger than the 20 MB limit' },
    });
    expect(toErrorMessage(error)).toBe('The file is larger than the 20 MB limit');
  });

  it('explains when the server cannot be reached', () => {
    expect(toErrorMessage(new HttpErrorResponse({ status: 0 }))).toContain(
      'Cannot reach the server',
    );
  });

  it('falls back to a generic message', () => {
    expect(toErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
