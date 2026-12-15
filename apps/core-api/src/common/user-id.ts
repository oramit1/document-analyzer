import { ConfigService } from '@nestjs/config';

// No auth yet: every document belongs to the configured default user.
export function defaultUserId(config: ConfigService): string {
  return config.getOrThrow<string>('DEFAULT_USER_ID');
}
