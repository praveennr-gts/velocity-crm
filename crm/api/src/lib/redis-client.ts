/**
 * Shared Redis client for non-BullMQ purposes (OAuth state cache,
 * rate-limit token buckets, single-flight locks).
 *
 * BullMQ has its own dedicated connection in `render-queue.ts` /
 * `social-publish-queue.ts` because it requires specific settings
 * (maxRetriesPerRequest: null) and shouldn't be shared with code that
 * uses pub/sub or blocking commands. This client is for "regular"
 * key/value operations (GET, SET, GETDEL, INCR, EXPIRE).
 *
 * Lazy initialization: connection is opened on first call so module
 * imports are cheap and the API can boot without Redis available
 * (calls just throw at the call site if Redis is down).
 *
 * Single connection per process — ioredis multiplexes commands, so
 * one connection handles all the application's non-blocking traffic.
 */

import { Redis } from 'ioredis';

let _client: Redis | null = null;

export function getRedisClient(): Redis {
  if (_client) return _client;
  const url = process.env.REDIS_URL ?? 'redis://redis:6379';
  _client = new Redis(url, {
    // App-level Redis traffic (state, locks, rate-limits) should fail
    // fast rather than retry indefinitely — the caller gets to decide
    // whether the operation is critical. BullMQ's queue connection has
    // its own maxRetriesPerRequest=null setting for blocking commands.
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    // ioredis logs aggressively to stderr by default. Tone down to errors
    // only; the structured logger covers the rest.
    showFriendlyErrorStack: process.env.NODE_ENV !== 'production',
  });
  _client.on('error', (err) => {
    // eslint-disable-next-line no-console
    console.error('[redis-client] error:', err.message);
  });
  return _client;
}

/** Cleanly close on process shutdown. Idempotent. */
export async function closeRedisClient(): Promise<void> {
  if (!_client) return;
  await _client.quit();
  _client = null;
}
