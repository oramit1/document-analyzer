import { FileStatus } from '@app/shared';

export interface ComposerState {
  enabled: boolean;
  placeholder: string;
}

const READY_PLACEHOLDER = 'Ask a question about this PDF';

/** What the chat composer allows, from what the page already knows (no extra request). */
export function composerState(
  fileStatus: FileStatus | null,
  awaitingAnswer: boolean,
): ComposerState {
  switch (fileStatus) {
    case FileStatus.Ready:
      return awaitingAnswer
        ? { enabled: false, placeholder: 'Waiting for the answer…' }
        : { enabled: true, placeholder: READY_PLACEHOLDER };
    case FileStatus.Uploading:
    case FileStatus.Processing:
      return { enabled: false, placeholder: 'Processing file…' };
    case FileStatus.Failed:
      return { enabled: false, placeholder: 'This file could not be processed' };
    case null:
      return { enabled: false, placeholder: 'This chat has no file' };
  }
}
