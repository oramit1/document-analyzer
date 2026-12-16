import { ErrorCode } from '@app/shared';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

export function chatNotFound(chatId: string): NotFoundException {
  return new NotFoundException({ code: ErrorCode.NotFound, message: `Chat ${chatId} not found` });
}

export function emptyQuestion(): BadRequestException {
  return new BadRequestException({
    code: ErrorCode.ValidationFailed,
    message: 'question must not be empty',
  });
}

export function fileNotReady(): ConflictException {
  return new ConflictException({
    code: ErrorCode.InvalidFileState,
    message: 'Questions can be asked once the file is ready',
  });
}
