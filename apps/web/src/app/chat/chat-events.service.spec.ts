import { TestBed } from '@angular/core/testing';
import {
  ChatEventsService,
  EVENT_SOURCE_FACTORY,
  type ChatStreamEvent,
} from './chat-events.service';

/** Minimal EventSource stand-in driven by the test. */
class FakeEventSource extends EventTarget {
  closed = false;
  constructor(readonly url: string) {
    super();
  }
  close(): void {
    this.closed = true;
  }
  open(): void {
    this.dispatchEvent(new Event('open'));
  }
  send(type: string, data: string): void {
    this.dispatchEvent(new MessageEvent(type, { data }));
  }
  dropConnection(): void {
    this.dispatchEvent(new Event('error'));
  }
}

function setup() {
  const sources: FakeEventSource[] = [];
  TestBed.configureTestingModule({
    providers: [
      {
        provide: EVENT_SOURCE_FACTORY,
        useValue: (url: string) => {
          const source = new FakeEventSource(url);
          sources.push(source);
          return source as unknown as EventSource;
        },
      },
    ],
  });
  const service = TestBed.inject(ChatEventsService);
  const received: ChatStreamEvent[] = [];
  const subscription = service.connect('c1').subscribe((event) => received.push(event));
  return { source: sources[0], received, subscription };
}

describe('ChatEventsService', () => {
  it('opens the chat events URL through the proxy', () => {
    const { source, subscription } = setup();

    expect(source.url).toBe('/api/chats/c1/events');
    subscription.unsubscribe();
  });

  it('emits typed events with parsed data', () => {
    const { source, received, subscription } = setup();

    source.send('status', '{"fileStatus":"ready"}');

    expect(received).toEqual([{ type: 'status', data: { fileStatus: 'ready' } }]);
    subscription.unsubscribe();
  });

  it('tells a server error event apart from a connection error', () => {
    const { source, received, subscription } = setup();

    source.send('error', '{"code":"INTERNAL_ERROR","message":"boom"}');
    source.dropConnection();

    expect(received).toEqual([
      { type: 'error', data: { code: 'INTERNAL_ERROR', message: 'boom' } },
    ]);
    subscription.unsubscribe();
  });

  it('emits reconnected when the stream reopens after a dropped connection', () => {
    const { source, received, subscription } = setup();

    source.open();
    expect(received).toEqual([]);
    source.dropConnection();
    source.open();

    expect(received).toEqual([{ type: 'reconnected' }]);
    subscription.unsubscribe();
  });

  it('ignores events whose data is not JSON', () => {
    const { source, received, subscription } = setup();

    source.send('status', 'oops');

    expect(received).toEqual([]);
    subscription.unsubscribe();
  });

  it('closes the EventSource on unsubscribe', () => {
    const { source, subscription } = setup();

    subscription.unsubscribe();

    expect(source.closed).toBe(true);
  });
});
