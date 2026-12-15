import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ChatsStore } from '../chats/chats.store';
import { ComposerComponent, type ComposerSubmit } from './composer.component';
import { UploadFlowService } from './upload-flow.service';

@Component({
  selector: 'app-new-chat-page',
  imports: [ComposerComponent],
  providers: [UploadFlowService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="new-chat">
      <h1 class="new-chat__title">Upload a PDF and ask a question</h1>
      <app-composer
        [busy]="flow.busy()"
        [progress]="flow.progress()"
        [error]="flow.error()"
        (changed)="flow.clearError()"
        (submitted)="send($event)"
      />
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      align-items: center;
      justify-content: center;
      padding: 24px 16px 15vh;
    }

    .new-chat {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 28px;
      width: 100%;
    }

    .new-chat__title {
      margin: 0;
      font-size: 28px;
      font-weight: 600;
      text-align: center;
      letter-spacing: -0.01em;
    }
  `,
})
export class NewChatPageComponent {
  protected readonly flow = inject(UploadFlowService);
  private readonly chatsStore = inject(ChatsStore);
  private readonly router = inject(Router);

  protected async send({ file, question }: ComposerSubmit): Promise<void> {
    const chatId = await this.flow.send(file, question);
    // Refresh the list even on failure: the chat may already have been created.
    await this.chatsStore.load();
    if (chatId) await this.router.navigate(['/chats', chatId]);
  }
}
