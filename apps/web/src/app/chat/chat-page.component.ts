import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FileStatus, MessageRole, SseEventType } from '@app/shared';
import { forkJoin, switchMap, tap } from 'rxjs';
import { ApiService } from '../shared/api.service';
import { toErrorMessage } from '../shared/api-error';
import { ComposerComponent } from '../upload/composer.component';
import { ChatEventsService, type ChatStreamEvent } from './chat-events.service';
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
  private readonly chatEvents = inject(ChatEventsService);
  private readonly injector = inject(Injector);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly userRole = MessageRole.User;
  protected readonly toErrorMessage = toErrorMessage;
  protected readonly conversation = rxResource({
    params: () => this.id(),
    stream: ({ params: chatId }) =>
      forkJoin({ chat: this.api.getChat(chatId), messages: this.api.getMessages(chatId) }),
  });

  /** Latest status pushed over SSE; newer than what the last API load returned. */
  private readonly liveStatus = signal<FileStatus | null>(null);
  protected readonly file = computed(() => {
    const file = this.conversation.value()?.chat.file;
    if (!file) return null;
    return { ...file, status: this.liveStatus() ?? file.status };
  });
  /** Only a new chat shows the skeleton; reloads after live updates keep the content on screen. */
  protected readonly firstLoad = computed(() => this.conversation.status() === 'loading');

  constructor() {
    toObservable(this.id)
      .pipe(
        tap(() => this.liveStatus.set(null)),
        switchMap((chatId) => this.chatEvents.connect(chatId)),
        takeUntilDestroyed(),
      )
      .subscribe((event) => this.onChatEvent(event));

    effect(() => {
      if (!this.conversation.hasValue()) return;
      afterNextRender(() => this.scrollToLatest(), { injector: this.injector });
    });
  }

  private onChatEvent(event: ChatStreamEvent): void {
    if (event.type === 'reconnected') {
      this.conversation.reload();
      return;
    }
    if (event.type !== SseEventType.Status) return;
    const known = this.liveStatus() ?? this.conversation.value()?.chat.file?.status;
    const changed = known !== event.data.fileStatus;
    this.liveStatus.set(event.data.fileStatus);
    // Ready/failed also change messages (e.g. a failed question): reload them from the API.
    const settled =
      event.data.fileStatus === FileStatus.Ready || event.data.fileStatus === FileStatus.Failed;
    if (changed && settled) this.conversation.reload();
  }

  private scrollToLatest(): void {
    const element = this.scroller()?.nativeElement;
    if (element) element.scrollTop = element.scrollHeight;
  }
}
