import type { AskRequest } from '@app/shared';
import { IsString, MaxLength } from 'class-validator';

// Same limit as the question sent with an upload (core-api `confirm`).
export const MAX_QUESTION_LENGTH = 4000;

export class AskBody implements AskRequest {
  @IsString()
  @MaxLength(MAX_QUESTION_LENGTH)
  question: string;
}
