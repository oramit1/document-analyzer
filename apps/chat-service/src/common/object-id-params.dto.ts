import { IsMongoId } from 'class-validator';

export class ChatIdParams {
  @IsMongoId()
  id: string;
}
