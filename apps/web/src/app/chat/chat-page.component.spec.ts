import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FileStatus, SseEventType, type ChatDetail, type MessageDto } from '@app/shared';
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

describe('ChatPageComponent', () => {
  let fixture: ComponentFixture<ChatPageComponent>;
  let element: HTMLElement;
  let events: Subject<ChatStreamEvent>;
  let chat: ChatDetail;
  let getChatCalls: number;
  let connectedTo: string[];
  let closed: number;

  beforeEach(async () => {
    events = new Subject<ChatStreamEvent>();
    chat = chatWithStatus(FileStatus.Processing);
    getChatCalls = 0;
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
            getMessages: () => of<MessageDto[]>([]),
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
    fixture = TestBed.createComponent(ChatPageComponent);
    fixture.componentRef.setInput('id', 'c1');
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  function badge(): string | undefined {
    return element.querySelector('.badge')?.textContent?.trim();
  }

  it('connects to the chat events stream', () => {
    expect(connectedTo).toEqual(['c1']);
    expect(closed).toBe(0);
  });

  it('shows a status change live and reloads the chat once it settles', async () => {
    expect(badge()).toBe('Processing');

    chat = chatWithStatus(FileStatus.Ready);
    events.next({ type: SseEventType.Status, data: { fileStatus: FileStatus.Ready } });
    await fixture.whenStable();

    expect(badge()).toBe('Ready');
    expect(getChatCalls).toBe(2);
  });

  it('does not reload when the pushed status matches the loaded one', async () => {
    events.next({ type: SseEventType.Status, data: { fileStatus: FileStatus.Processing } });
    await fixture.whenStable();

    expect(getChatCalls).toBe(1);
  });

  it('shows a failed ingestion live', async () => {
    chat = chatWithStatus(FileStatus.Failed);
    events.next({ type: SseEventType.Status, data: { fileStatus: FileStatus.Failed } });
    await fixture.whenStable();

    expect(badge()).toBe('Failed');
  });

  it('closes the stream when the page is destroyed', () => {
    fixture.destroy();

    expect(closed).toBe(1);
  });

  it('reloads the chat after a reconnect', async () => {
    events.next({ type: 'reconnected' });
    await fixture.whenStable();

    expect(getChatCalls).toBe(2);
  });
});
