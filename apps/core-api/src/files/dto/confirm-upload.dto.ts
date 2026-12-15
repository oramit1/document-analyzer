import type { ConfirmUploadRequest } from '@app/shared';
import { IsMongoId, IsOptional, IsString, MaxLength } from 'class-validator';

const MAX_QUESTION_LENGTH = 4000;

export class ConfirmUploadBody implements ConfirmUploadRequest {
  @IsMongoId()
  fileId: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_QUESTION_LENGTH)
  question?: string;
}
