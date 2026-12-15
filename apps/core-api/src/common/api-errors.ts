import { ErrorCode } from '@app/shared';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

export function chatNotFound(chatId: string): NotFoundException {
  return new NotFoundException({ code: ErrorCode.NotFound, message: `Chat ${chatId} not found` });
}

export function fileNotFound(fileId: string): NotFoundException {
  return new NotFoundException({ code: ErrorCode.NotFound, message: `File ${fileId} not found` });
}

export function chatAlreadyHasFile(): ConflictException {
  return new ConflictException({
    code: ErrorCode.ChatAlreadyHasFile,
    message: 'This chat already has a file',
  });
}

export function unsupportedFileType(): BadRequestException {
  return new BadRequestException({
    code: ErrorCode.UnsupportedFileType,
    message: 'Only PDF files are supported',
  });
}

export function fileTooLarge(maxMb: number): BadRequestException {
  return new BadRequestException({
    code: ErrorCode.FileTooLarge,
    message: `The file is larger than the ${maxMb} MB limit`,
  });
}

export function uploadMissing(): BadRequestException {
  return new BadRequestException({
    code: ErrorCode.UploadMissing,
    message: 'The file was not uploaded',
  });
}

export function uploadMismatch(): BadRequestException {
  return new BadRequestException({
    code: ErrorCode.UploadMismatch,
    message: 'The uploaded file does not match the requested upload',
  });
}

export function invalidFileState(): ConflictException {
  return new ConflictException({
    code: ErrorCode.InvalidFileState,
    message: 'The file has already been confirmed',
  });
}
