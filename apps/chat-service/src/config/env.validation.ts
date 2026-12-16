import { plainToInstance } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsString, Max, Min, validateSync } from 'class-validator';

// Optional: keeps .env files written before follow-ups existed working.
export const DEFAULT_CHAT_HISTORY_LIMIT = 6;

export class EnvironmentVariables {
  @IsInt()
  @Min(1)
  @Max(65535)
  CHAT_SERVICE_PORT: number;

  @IsString()
  @IsNotEmpty()
  DEFAULT_USER_ID: string;

  @IsString()
  @IsNotEmpty()
  MONGO_URI: string;

  @IsString()
  @IsNotEmpty()
  REDIS_URL: string;

  @IsString()
  @IsNotEmpty()
  GEMINI_API_KEY: string;

  @IsString()
  @IsNotEmpty()
  LLM_MODEL: string;

  @IsString()
  @IsNotEmpty()
  EMBEDDING_MODEL: string;

  @IsInt()
  @Min(1)
  EMBEDDING_DIMENSIONS: number;

  @IsInt()
  @Min(1)
  RETRIEVAL_TOP_K: number;

  /** Cosine `vectorSearchScore` is in [0, 1]; 0 lets every retrieved chunk through. */
  @IsNumber()
  @Min(0)
  @Max(1)
  MIN_RELEVANCE_SCORE: number;

  /** Answered messages (user + assistant) given to follow-up questions; 0 turns history off. */
  @IsInt()
  @Min(0)
  CHAT_HISTORY_LIMIT: number = DEFAULT_CHAT_HISTORY_LIMIT;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated);
  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration:\n${errors.toString()}`);
  }
  return validated;
}
