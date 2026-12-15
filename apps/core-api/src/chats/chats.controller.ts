import type { ChatDetail, ChatSummary, MessageDto, UploadUrlResponse } from '@app/shared';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ChatIdParams } from '../common/object-id-params.dto.js';
import { ConfirmUploadBody } from '../files/dto/confirm-upload.dto.js';
import { UploadUrlBody } from '../files/dto/upload-url.dto.js';
import { ChatsService } from './chats.service.js';

@Controller('chats')
export class ChatsController {
  constructor(private readonly chatsService: ChatsService) {}

  @Post()
  create(): Promise<ChatSummary> {
    return this.chatsService.create();
  }

  @Get()
  list(): Promise<ChatSummary[]> {
    return this.chatsService.list();
  }

  @Get(':id')
  getDetail(@Param() params: ChatIdParams): Promise<ChatDetail> {
    return this.chatsService.getDetail(params.id);
  }

  @Get(':id/messages')
  getMessages(@Param() params: ChatIdParams): Promise<MessageDto[]> {
    return this.chatsService.getMessages(params.id);
  }

  @Post(':id/file/upload-url')
  createUploadUrl(
    @Param() params: ChatIdParams,
    @Body() body: UploadUrlBody,
  ): Promise<UploadUrlResponse> {
    return this.chatsService.createUploadUrl(params.id, body);
  }

  @Post(':id/file/confirm')
  @HttpCode(HttpStatus.OK)
  confirmUpload(
    @Param() params: ChatIdParams,
    @Body() body: ConfirmUploadBody,
  ): Promise<ChatDetail> {
    return this.chatsService.confirmUpload(params.id, body);
  }
}
