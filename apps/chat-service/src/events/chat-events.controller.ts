import { Controller, Header, Param, Sse, type MessageEvent } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { ChatIdParams } from '../common/object-id-params.dto.js';
import { ChatEventsService } from './chat-events.service.js';

@Controller('chats')
export class ChatEventsController {
  constructor(private readonly chatEvents: ChatEventsService) {}

  @Sse(':id/events')
  // Tells reverse proxies (e.g. Nginx) not to buffer the stream.
  @Header('X-Accel-Buffering', 'no')
  async events(@Param() params: ChatIdParams): Promise<Observable<MessageEvent>> {
    await this.chatEvents.assertChatExists(params.id);
    return this.chatEvents.stream(params.id);
  }
}
