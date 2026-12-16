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
import {
  FileStatus,
  MessageRole,
  MessageStatus,
  SseEventType,
  type Citation,
  type MessageDto,
} from '@app/shared';
import { forkJoin, switchMap, tap } from 'rxjs';
import { ApiService } from '../shared/api.service';
import { toErrorMessage } from '../shared/api-error';
import { ComposerComponent } from '../upload/composer.component';
import { ChatEventsService, type ChatStreamEvent } from './chat-events.service';
import { citationLabel } from './citation-label';
import { composerState } from './composer-state';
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

  /** Text of the answer being streamed; dropped once the saved message is loaded. */
  private readonly streaming = signal<{ messageId: string; text: string } | null>(null);
  protected readonly liveAnswer = computed(() => {
    const streaming = this.streaming();
    const saved = this.conversation.value()?.messages ?? [];
    return streaming && !saved.some((message) => message.id === streaming.messageId)
      ? streaming
      : null;
  });
  /** The last question has no answer yet (pending in the queue or being answered). */
  protected readonly awaitingAnswer = computed(() => {
    const last = this.conversation.value()?.messages.at(-1);
    return (
      last?.role === MessageRole.User &&
      (last.status === MessageStatus.Pending || last.status === MessageStatus.Answering)
    );
  });
  protected readonly composer = computed(() =>
    composerState(this.file()?.status ?? null, this.asking() || this.awaitingAnswer()),
  );
  protected readonly asking = signal(false);
  protected readonly askError = signal<string | null>(null);
  /** Citation whose snippet is shown, as `messageId:ref`. */
  protected readonly openCitation = signal<string | null>(null);
  protected readonly failedStatus = MessageStatus.Failed;
  protected readonly citationLabel = citationLabel;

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
        tap(() => this.resetLiveState()),
        switchMap((chatId) => this.chatEvents.connect(chatId)),
        takeUntilDestroyed(),
      )
      .subscribe((event) => this.onChatEvent(event));

    effect(() => {
      if (!this.conversation.hasValue()) return;
      // Also follow the answer while it streams in.
      this.conversation.value();
      this.liveAnswer();
      afterNextRender(() => this.scrollToLatest(), { injector: this.injector });
    });
  }

  protected ask(question: string): void {
    const chatId = this.id();
    this.asking.set(true);
    this.askError.set(null);
    this.api.ask(chatId, { question }).subscribe({
      next: (message) => {
        this.asking.set(false);
        if (chatId === this.id()) this.appendMessage(message);
      },
      error: (error: unknown) => {
        this.asking.set(false);
        this.askError.set(toErrorMessage(error));
      },
    });
  }

  protected toggleCitation(message: MessageDto, citation: Citation): void {
    const key = `${message.id}:${citation.ref}`;
    this.openCitation.update((open) => (open === key ? null : key));
  }

  protected isCitationOpen(message: MessageDto, citation: Citation): boolean {
    return this.openCitation() === `${message.id}:${citation.ref}`;
  }

  private resetLiveState(): void {
    this.liveStatus.set(null);
    this.streaming.set(null);
    this.askError.set(null);
    this.openCitation.set(null);
  }

  private appendMessage(message: MessageDto): void {
    this.conversation.update((data) =>
      data ? { ...data, messages: [...data.messages, message] } : data,
    );
  }

  private onChatEvent(event: ChatStreamEvent): void {
    switch (event.type) {
      case 'reconnected':
        this.conversation.reload();
        return;
      case SseEventType.Token:
        this.streaming.update((current) =>
          current?.messageId === event.data.messageId
            ? { ...current, text: current.text + event.data.text }
            : { messageId: event.data.messageId, text: event.data.text },
        );
        return;
      case SseEventType.Done:
      case SseEventType.Error:
        // The saved answer (or the failed question) is the source of truth.
        this.conversation.reload();
        return;
      case SseEventType.Status:
        this.onStatus(event.data.fileStatus);
        return;
      case SseEventType.Citations:
        // Citations come with the saved message loaded after `done`.
        return;
    }
  }

  private onStatus(fileStatus: FileStatus): void {
    const known = this.liveStatus() ?? this.conversation.value()?.chat.file?.status;
    const changed = known !== fileStatus;
    this.liveStatus.set(fileStatus);
    // Ready/failed also change messages (e.g. a failed question): reload them from the API.
    const settled = fileStatus === FileStatus.Ready || fileStatus === FileStatus.Failed;
    if (changed && settled) this.conversation.reload();
  }

  private scrollToLatest(): void {
    const element = this.scroller()?.nativeElement;
    if (element) element.scrollTop = element.scrollHeight;
  }
}
