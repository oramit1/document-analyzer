import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
  FileStatus,
  MessageRole,
  MessageStatus,
  SseEventType,
  type ChatDetail,
  type MessageDto,
} from '@app/shared';
import { Observable, Subject, of } from 'rxjs';
import { ApiService } from '../shared/api.service';
import { ChatEventsService, type ChatStreamEvent } from './chat-events.service';
import { ChatPageComponent } from './chat-page.component';

function chatWithStatus(status: FileStatus): ChatDetail {
  return {
    id: 'c1',
    title: 'report.pdf',
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
    file: { id: 'f1', originalName: 'report.pdf', sizeBytes: 1024, status, error: null },
  };
}

function message(overrides: Partial<MessageDto>): MessageDto {
  return {
    id: 'm1',
    chatId: 'c1',
    role: MessageRole.User,
    content: 'What is covered?',
    status: MessageStatus.Answered,
    citations: [],
    createdAt: '2026-12-16T00:00:00.000Z',
    ...overrides,
  };
}

const ANSWER = message({
  id: 'a1',
  role: MessageRole.Assistant,
  content: 'Parts and labour [1].',
  citations: [
    {
      ref: 1,
      chunkId: 'k1',
      page: 3,
      startLine: 10,
      endLine: 14,
      snippet: 'The warranty covers parts and labour.',
    },
  ],
});

describe('ChatPageComponent', () => {
  let fixture: ComponentFixture<ChatPageComponent>;
  let element: HTMLElement;
  let events: Subject<ChatStreamEvent>;
  let chat: ChatDetail;
  let messages: MessageDto[];
  let getChatCalls: number;
  let asked: string[];
  let connectedTo: string[];
  let closed: number;

  beforeEach(() => {
    events = new Subject<ChatStreamEvent>();
    chat = chatWithStatus(FileStatus.Processing);
    messages = [];
    getChatCalls = 0;
    asked = [];
    connectedTo = [];
    closed = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ApiService,
          useValue: {
            getChat: () => {
              getChatCalls += 1;
              return of(chat);
            },
            getMessages: () => of(messages),
            ask: (_chatId: string, request: { question: string }) => {
              asked.push(request.question);
              return of(
                message({ id: 'q2', content: request.question, status: MessageStatus.Pending }),
              );
            },
          },
        },
        {
          provide: ChatEventsService,
          useValue: {
            connect: (chatId: string) => {
              connectedTo.push(chatId);
              return new Observable<ChatStreamEvent>((subscriber) => {
                const subscription = events.subscribe(subscriber);
                return () => {
                  closed += 1;
                  subscription.unsubscribe();
                };
              });
            },
          },
        },
      ],
    });
  });

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(ChatPageComponent);
    fixture.componentRef.setInput('id', 'c1');
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  async function emit(event: ChatStreamEvent): Promise<void> {
    events.next(event);
    await fixture.whenStable();
  }

  function badge(): string | undefined {
    return element.querySelector('.badge')?.textContent?.trim();
  }

  function textarea(): HTMLTextAreaElement {
    const found = element.querySelector<HTMLTextAreaElement>('textarea');
    if (!found) throw new Error('textarea not found');
    return found;
  }

  function texts(selector: string): string[] {
    return Array.from(element.querySelectorAll(selector), (node) =>
      (node.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  }

  describe('live file status', () => {
    beforeEach(render);

    it('connects to the chat events stream', () => {
      expect(connectedTo).toEqual(['c1']);
      expect(closed).toBe(0);
    });

    it('shows a status change live and reloads the chat once it settles', async () => {
      expect(badge()).toBe('Processing');

      chat = chatWithStatus(FileStatus.Ready);
      await emit({ type: SseEventType.Status, data: { fileStatus: FileStatus.Ready } });

      expect(badge()).toBe('Ready');
      expect(getChatCalls).toBe(2);
    });

    it('does not reload when the pushed status matches the loaded one', async () => {
      await emit({ type: SseEventType.Status, data: { fileStatus: FileStatus.Processing } });

      expect(getChatCalls).toBe(1);
    });

    it('shows a failed ingestion live', async () => {
      chat = chatWithStatus(FileStatus.Failed);
      await emit({ type: SseEventType.Status, data: { fileStatus: FileStatus.Failed } });

      expect(badge()).toBe('Failed');
    });

    it('locks the composer while the file is processing', () => {
      expect(textarea().readOnly).toBe(true);
      expect(textarea().placeholder).toBe('Processing file…');
      expect(element.querySelector('[aria-label="Attach a PDF"]')).toBeNull();
    });

    it('closes the stream when the page is destroyed', () => {
      fixture.destroy();

      expect(closed).toBe(1);
    });

    it('reloads the chat after a reconnect', async () => {
      await emit({ type: 'reconnected' });

      expect(getChatCalls).toBe(2);
    });
  });

  describe('answering', () => {
    beforeEach(() => {
      chat = chatWithStatus(FileStatus.Ready);
    });

    it('sends a question, shows it and waits for the answer', async () => {
      messages = [message({}), ANSWER];
      await render();
      expect(textarea().readOnly).toBe(false);

      textarea().value = 'And the battery?';
      textarea().dispatchEvent(new Event('input'));
      textarea().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await fixture.whenStable();

      expect(asked).toEqual(['And the battery?']);
      expect(texts('.message--user .message__body').at(-1)).toBe('And the battery?');
      expect(element.querySelector('.thinking')).not.toBeNull();
      expect(textarea().readOnly).toBe(true);
      expect(textarea().value).toBe('');
    });

    it('shows the thinking indicator for a question still pending when the chat opens', async () => {
      messages = [message({ status: MessageStatus.Answering })];
      await render();

      expect(element.querySelector('.thinking')).not.toBeNull();
      expect(textarea().placeholder).toBe('Waiting for the answer…');
    });

    it('streams tokens into an answer bubble, then shows the saved answer after done', async () => {
      messages = [message({ status: MessageStatus.Answering })];
      await render();

      await emit({ type: SseEventType.Token, data: { messageId: 'a1', text: 'Parts and ' } });
      await emit({ type: SseEventType.Token, data: { messageId: 'a1', text: 'labour [1].' } });
      expect(texts('.message--assistant .message__body')).toEqual(['Parts and labour [1].']);
      expect(element.querySelector('.thinking')).toBeNull();

      messages = [message({}), ANSWER];
      await emit({ type: SseEventType.Done, data: { messageId: 'a1' } });

      expect(texts('.message--assistant .message__body')).toEqual(['Parts and labour [1].']);
      expect(texts('.citation')).toEqual(['1 p. 3, lines 10–14']);
      expect(textarea().readOnly).toBe(false);
    });

    it('reopens a chat with its whole history and citation chips', async () => {
      messages = [
        message({ id: 'q1', content: 'How long is the warranty?' }),
        message({
          ...ANSWER,
          id: 'a1',
          content: 'Three years [1].',
          citations: [{ ...ANSWER.citations[0], page: 2, startLine: 13, endLine: 13 }],
        }),
        message({ id: 'q2', content: 'And what does it not cover?' }),
        ANSWER,
      ];
      await render();

      expect(texts('.message .message__body')).toEqual([
        'How long is the warranty?',
        'Three years [1].',
        'And what does it not cover?',
        'Parts and labour [1].',
      ]);
      expect(texts('.citation')).toEqual(['1 p. 2, line 13', '1 p. 3, lines 10–14']);
      expect(element.querySelector('.thinking')).toBeNull();
      expect(textarea().readOnly).toBe(false);
    });

    it('shows a citation snippet on click and as a tooltip', async () => {
      messages = [message({}), ANSWER];
      await render();
      const chip = element.querySelector<HTMLButtonElement>('.citation');

      expect(chip?.title).toBe('The warranty covers parts and labour.');
      chip?.click();
      await fixture.whenStable();

      expect(texts('.snippet')).toEqual([
        '[1] p. 3, lines 10–14 The warranty covers parts and labour.',
      ]);
      expect(chip?.getAttribute('aria-expanded')).toBe('true');
    });

    it('reloads on an error event and marks the failed question', async () => {
      messages = [message({ status: MessageStatus.Answering })];
      await render();

      messages = [message({ status: MessageStatus.Failed })];
      await emit({
        type: SseEventType.Error,
        data: { messageId: 'm1', code: 'ANSWER_FAILED', message: 'failed' },
      });

      expect(texts('.message__error')).toEqual(['This question could not be answered.']);
      expect(element.querySelector('.thinking')).toBeNull();
      expect(textarea().readOnly).toBe(false);
    });
  });
});
