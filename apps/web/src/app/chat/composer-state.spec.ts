import { FileStatus } from '@app/shared';
import { composerState } from './composer-state';

describe('composerState', () => {
  it('is open when the file is ready and no question is waiting', () => {
    expect(composerState(FileStatus.Ready, false).enabled).toBe(true);
  });

  it('is locked while a question is waiting for its answer', () => {
    expect(composerState(FileStatus.Ready, true)).toEqual({
      enabled: false,
      placeholder: 'Waiting for the answer…',
    });
  });

  it('is locked while the file is processing', () => {
    expect(composerState(FileStatus.Processing, false)).toEqual({
      enabled: false,
      placeholder: 'Processing file…',
    });
  });

  it('is locked when the file failed', () => {
    expect(composerState(FileStatus.Failed, false).enabled).toBe(false);
  });
});
