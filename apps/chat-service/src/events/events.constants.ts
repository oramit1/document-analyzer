export const HEARTBEAT_INTERVAL_MS = 15_000;
export const HEARTBEAT_COMMENT = 'heartbeat';

/** Dedicated connection: a Redis client in subscriber mode can't run other commands. */
export const REDIS_SUBSCRIBER = Symbol('REDIS_SUBSCRIBER');
