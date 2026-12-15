import { Injectable, InjectionToken, inject } from '@angular/core';
import { SseEventType, type SseEvent } from '@app/shared';
import { Observable } from 'rxjs';

/** Emitted when the stream comes back after a dropped connection: reload state from the API. */
export interface ReconnectedEvent {
  type: 'reconnected';
}

export type ChatStreamEvent = SseEvent | ReconnectedEvent;

export const EVENT_SOURCE_FACTORY = new InjectionToken<(url: string) => EventSource>(
  'EVENT_SOURCE_FACTORY',
  { providedIn: 'root', factory: () => (url: string) => new EventSource(url) },
);

const EVENTS_URL = (chatId: string) => `/api/chats/${chatId}/events`;
const EVENT_TYPES = Object.values(SseEventType);

/** Wraps one EventSource per subscription; unsubscribing closes it. */
@Injectable({ providedIn: 'root' })
export class ChatEventsService {
  private readonly createEventSource = inject(EVENT_SOURCE_FACTORY);

  connect(chatId: string): Observable<ChatStreamEvent> {
    return new Observable<ChatStreamEvent>((subscriber) => {
      const source = this.createEventSource(EVENTS_URL(chatId));
      let connectionLost = false;

      source.addEventListener('open', () => {
        if (!connectionLost) return;
        connectionLost = false;
        subscriber.next({ type: 'reconnected' });
      });

      for (const type of EVENT_TYPES) {
        source.addEventListener(type, (event: Event) => {
          // `error` is both a server event name and EventSource's own connection-error event;
          // only server events carry data. EventSource retries dropped connections by itself.
          if (!(event instanceof MessageEvent)) {
            connectionLost = true;
            return;
          }
          const parsed = parseEvent(type, event);
          if (parsed) subscriber.next(parsed);
        });
      }

      return () => source.close();
    });
  }
}

function parseEvent(type: SseEventType, event: MessageEvent): SseEvent | null {
  if (typeof event.data !== 'string') return null;
  try {
    const data: unknown = JSON.parse(event.data);
    if (typeof data !== 'object' || data === null) return null;
    return { type, data } as SseEvent;
  } catch {
    return null;
  }
}
