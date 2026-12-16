import type { MessageDto } from '@app/shared';
import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ChatIdParams } from '../common/object-id-params.dto.js';
import { AskBody } from './ask-body.dto.js';
import { AskService } from './ask.service.js';

@Controller('chats')
export class AskController {
  constructor(private readonly askService: AskService) {}

  /** 202: the answer arrives later over the chat's SSE stream. */
  @Post(':id/ask')
  @HttpCode(HttpStatus.ACCEPTED)
  ask(@Param() params: ChatIdParams, @Body() body: AskBody): Promise<MessageDto> {
    return this.askService.ask(params.id, body.question);
  }
}
