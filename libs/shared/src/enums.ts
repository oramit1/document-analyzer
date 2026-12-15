export enum FileStatus {
  Uploading = 'uploading',
  Processing = 'processing',
  Ready = 'ready',
  Failed = 'failed',
}

export enum MessageStatus {
  Pending = 'pending',
  Answering = 'answering',
  Answered = 'answered',
  Failed = 'failed',
}

export enum MessageRole {
  User = 'user',
  Assistant = 'assistant',
}
