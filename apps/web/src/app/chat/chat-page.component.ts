import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MessageRole } from '@app/shared';
import { forkJoin } from 'rxjs';
import { ApiService } from '../shared/api.service';
import { toErrorMessage } from '../shared/api-error';
import { ComposerComponent } from '../upload/composer.component';
import { FileCardComponent } from './file-card.component';

@Component({
  selector: 'app-chat-page',
  imports: [ComposerComponent, FileCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chat-page.component.html',
  styleUrl: './chat-page.component.css',
})
export class ChatPageComponent {
  /** Bound from the `:id` route parameter. */
  readonly id = input.required<string>();

  private readonly api = inject(ApiService);
  private readonly injector = inject(Injector);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly userRole = MessageRole.User;
  protected readonly toErrorMessage = toErrorMessage;
  protected readonly conversation = rxResource({
    params: () => this.id(),
    stream: ({ params: chatId }) =>
      forkJoin({ chat: this.api.getChat(chatId), messages: this.api.getMessages(chatId) }),
  });

  constructor() {
    effect(() => {
      if (!this.conversation.hasValue()) return;
      afterNextRender(() => this.scrollToLatest(), { injector: this.injector });
    });
  }

  private scrollToLatest(): void {
    const element = this.scroller()?.nativeElement;
    if (element) element.scrollTop = element.scrollHeight;
  }
}
