import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, lastValueFrom, tap } from 'rxjs';
import { PDF_CONTENT_TYPE } from '@app/shared';
import { ApiService } from '../shared/api.service';
import { toErrorMessage } from '../shared/api-error';
import { UploadService } from '../shared/upload.service';

/** One upload: create chat → presigned URL → PUT to S3 → confirm. Provided per page. */
@Injectable()
export class UploadFlowService {
  private readonly api = inject(ApiService);
  private readonly uploads = inject(UploadService);

  private readonly busyState = signal(false);
  private readonly progressState = signal<number | null>(null);
  private readonly errorState = signal<string | null>(null);

  /** A chat created by an attempt that failed later; the next attempt reuses it. */
  private retryChatId: string | null = null;

  readonly busy = this.busyState.asReadonly();
  readonly progress = this.progressState.asReadonly();
  readonly error = this.errorState.asReadonly();

  /** Returns the new chat id, or null when a step failed (see `error`). */
  async send(file: File, question: string): Promise<string | null> {
    this.busyState.set(true);
    this.errorState.set(null);
    this.progressState.set(null);
    try {
      const chatId = this.retryChatId ?? (await firstValueFrom(this.api.createChat())).id;
      this.retryChatId = chatId;
      // A retry replaces the failed attempt's file, which is still `uploading`.
      const { fileId, uploadUrl } = await firstValueFrom(
        this.api.createUploadUrl(chatId, {
          originalName: file.name,
          sizeBytes: file.size,
          contentType: PDF_CONTENT_TYPE,
        }),
      );
      this.progressState.set(0);
      await lastValueFrom(
        this.uploads
          .putPdf(uploadUrl, file)
          .pipe(tap((percent) => this.progressState.set(percent))),
      );
      await firstValueFrom(this.api.confirmUpload(chatId, { fileId, question }));
      this.retryChatId = null;
      return chatId;
    } catch (error) {
      this.errorState.set(toErrorMessage(error));
      this.progressState.set(null);
      return null;
    } finally {
      this.busyState.set(false);
    }
  }

  clearError(): void {
    this.errorState.set(null);
  }
}
