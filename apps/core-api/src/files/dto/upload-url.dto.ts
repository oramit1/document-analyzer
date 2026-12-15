import type { UploadUrlRequest } from '@app/shared';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

const MAX_FILE_NAME_LENGTH = 255;

export class UploadUrlBody implements UploadUrlRequest {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_FILE_NAME_LENGTH)
  originalName: string;

  @IsInt()
  @Min(1)
  sizeBytes: number;

  // The allowed type is checked in FilesService so the error carries UNSUPPORTED_FILE_TYPE.
  @IsString()
  @IsNotEmpty()
  contentType: string;
}
