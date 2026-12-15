import { Injectable, inject, signal } from '@angular/core';
import type { ChatSummary } from '@app/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../shared/api.service';
import { toErrorMessage } from '../shared/api-error';

/** The sidebar's chat list, shared so a new chat shows up as soon as it's created. */
@Injectable({ providedIn: 'root' })
export class ChatsStore {
  private readonly api = inject(ApiService);

  private readonly chatsState = signal<ChatSummary[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);

  readonly chats = this.chatsState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();

  async load(): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);
    try {
      this.chatsState.set(await firstValueFrom(this.api.listChats()));
    } catch (error) {
      this.errorState.set(toErrorMessage(error));
    } finally {
      this.loadingState.set(false);
    }
  }
}
