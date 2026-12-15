import { ErrorCode, type ApiError } from '@app/shared';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.ValidationFailed,
  [HttpStatus.NOT_FOUND]: ErrorCode.NotFound,
};

// Every error leaves the API as { code, message }.
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toApiError(exception);
    response.status(status).json(body);
  }

  private toApiError(exception: unknown): { status: number; body: ApiError } {
    if (!(exception instanceof HttpException)) {
      this.logger.error(
        'Unhandled error',
        exception instanceof Error ? exception.stack : exception,
      );
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        body: { code: ErrorCode.InternalError, message: 'Something went wrong' },
      };
    }
    const status = exception.getStatus();
    const payload = exception.getResponse();
    return {
      status,
      body: {
        code: readCode(payload) ?? STATUS_CODES[status] ?? ErrorCode.InternalError,
        message: readMessage(payload) ?? exception.message,
      },
    };
  }
}

function readCode(payload: string | object): ErrorCode | undefined {
  if (typeof payload !== 'object' || !('code' in payload)) return undefined;
  const { code } = payload;
  return Object.values(ErrorCode).find((value) => value === code);
}

function readMessage(payload: string | object): string | undefined {
  if (typeof payload === 'string') return payload;
  if (!('message' in payload)) return undefined;
  const { message } = payload;
  if (Array.isArray(message)) return message.map(String).join('; ');
  return typeof message === 'string' ? message : undefined;
}
