/**
 * Social publish worker — BullMQ consumer for the `social-publishes` queue.
 *
 * Runs in-process inside the API container (no separate worker
 * container needed — publish work is network-bound and low volume).
 * Can be lifted to a dedicated process later by swapping the import
 * in server.ts for a separate entry point.
 *
 * ── Job lifecycle inside this worker ─────────────────────────────────────
 *
 *   1. Pull job from queue (payload: SocialPublishJob)
 *   2. Load the publish row + post row + account row from DB
 *   3. Idempotency check: if publish row already has external_post_id,
 *      return that result without touching the platform
 *   4. Decrypt the account's access_token + refresh_token
 *   5. Single-flight token-refresh lock if expiry within buffer
 *   6. Resolve publisher via registry (real for prod, mock for dev no-creds)
 *   7. Call publisher.publish() — wrapped in try/catch
 *      • PublishRetryError → throw to BullMQ (triggers backoff retry)
 *      • PublishFatalError → update row status=failed, return without throwing
 *      • Other unexpected errors → log + treat as fatal (alert priority)
 *   8. On success: update row status=posted with external_post_id, permalink
 *   9. Always: stamp updated_at, set attempted_at
 *
 * ── Concurrency ──────────────────────────────────────────────────────────
 *
 * Publish jobs are network-bound, so we can run several in parallel
 * per worker. Default 2 per replica. Increase via SOCIAL_PUBLISH_CONCURRENCY
 * env if the publish queue ever backs up.
 *
 * ── Token refresh ────────────────────────────────────────────────────────
 *
 * Each publish first checks token_expires_at. If within REFRESH_BUFFER_MS
 * of expiry (or already expired), the worker:
 *   1. Acquires a Redis single-flight lock on (agent_id, platform)
 *      so 10 simultaneous publishes for the same account don't all
 *      call refresh in parallel
 *   2. Calls publisher.refreshTokens(account)
 *   3. Re-encrypts the new token and writes back to social_accounts
 *   4. Releases the lock
 *   5. Continues with the refreshed account
 *
 * If refresh fails or the publisher doesn't implement refresh, the
 * worker throws a fatal error so the row becomes failed + the UI
 * prompts the agent to reconnect.
 */

import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { and, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { decryptToken, decryptTokenOrNull, encryptToken, encryptTokenOrNull } from '../lib/oauth-tokens.js';
import { publisherFor } from '../lib/publishers/registry.js';
import type {
  DecryptedSocialAccount,
  RefreshedTokens,
  SocialPublisher,
} from '../lib/publishers/SocialPublisher.js';
import {
  PublishFatalError,
  PublishRetryError,
} from '../lib/publishers/SocialPublisher.js';
import type { SocialPublishJob } from '../lib/social-publish-queue.js';
import { getRedisClient } from '../lib/redis-client.js';

const QUEUE_NAME = process.env.SOCIAL_PUBLISH_QUEUE_NAME ?? 'social-publishes';
const REDIS_URL = process.env.REDIS_URL ?? 'redis://redis:6379';

/** Token expiry buffer — refresh tokens that expire within this many ms.
 *  7 days for Meta's 60-day long-lived tokens gives lots of slack. */
const REFRESH_BUFFER_MS = 7 * 24 * 60 * 60 * 1000;

/** How many concurrent publish jobs per worker process. Network-bound
 *  so 2-4 is comfortable; rate-limit budgets are enforced separately. */
const CONCURRENCY = Number(process.env.SOCIAL_PUBLISH_CONCURRENCY ?? 2);

/** Redis lock TTL for token refresh. Long enough for a real refresh
 *  round-trip + buffer; short enough that a crashed worker doesn't
 *  hold the lock forever. */
const REFRESH_LOCK_TTL_SECONDS = 30;

let _worker: Worker<SocialPublishJob> | null = null;
let _workerConnection: Redis | null = null;

/**
 * Start the worker. Idempotent — calling twice is a no-op. Called
 * from server.ts at boot.
 */
export function startSocialPublishWorker(): void {
  if (_worker) return;
  _workerConnection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
  _worker = new Worker<SocialPublishJob>(QUEUE_NAME, handleJob, {
    connection:  _workerConnection,
    concurrency: CONCURRENCY,
  });
  _worker.on('completed', (job) => {
    // eslint-disable-next-line no-console
    console.log(
      `[social-publish-worker] ✓ ${job.data.platform} for post ${job.data.postId} ` +
      `(publish row ${job.data.publishRowId})`,
    );
  });
  _worker.on('failed', async (job, err) => {
    if (!job) return;
    // eslint-disable-next-line no-console
    console.warn(
      `[social-publish-worker] ✗ ${job.data.platform} for post ${job.data.postId}: ` +
      `${err?.message ?? 'unknown'} (attempt ${job.attemptsMade}/${job.opts.attempts ?? 1})`,
    );
    // When BullMQ has exhausted all retry attempts, our worker's
    // try/catch isn't re-entered — it just rethrows the last
    // PublishRetryError. That leaves the publish row stuck at
    // 'uploading' forever and the parent post at 'publishing'.
    // Catch the terminal-failed event here and mark the row failed
    // with the last error so the card transitions to "Failed" and
    // the agent can retry. Only fire on the final attempt — earlier
    // attempts get more retries from BullMQ.
    const maxAttempts = job.opts.attempts ?? 1;
    if (job.attemptsMade >= maxAttempts) {
      try {
        await markPublishFailed(
          job.data.publishRowId,
          'retries_exhausted',
          `Gave up after ${maxAttempts} attempts: ${err?.message ?? 'unknown'}`,
        );
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error('[social-publish-worker] failed to mark row failed after retries exhausted', e);
      }
    }
  });
  // eslint-disable-next-line no-console
  console.log(`[social-publish-worker] started — queue=${QUEUE_NAME} concurrency=${CONCURRENCY}`);
}

/** Clean shutdown. Called from SIGTERM handler in server.ts. */
export async function stopSocialPublishWorker(): Promise<void> {
  if (_worker) await _worker.close();
  if (_workerConnection) await _workerConnection.quit();
  _worker = null;
  _workerConnection = null;
}

// ── Job handler ──────────────────────────────────────────────────────────

async function handleJob(job: import('bullmq').Job<SocialPublishJob>): Promise<void> {
  const { publishRowId, postId, accountId, platform, videoUrl, idempotencyKey } = job.data;

  // 1. Load the rows. Single round-trip via parallel queries.
  const [publishRowResult, postResult, accountResult] = await Promise.all([
    db.select().from(schema.socialPostPublishes).where(eq(schema.socialPostPublishes.id, publishRowId)).limit(1),
    db.select().from(schema.socialPosts).where(eq(schema.socialPosts.id, postId)).limit(1),
    db.select().from(schema.socialAccounts).where(eq(schema.socialAccounts.id, accountId)).limit(1),
  ]);

  if (publishRowResult.length === 0) {
    // Publish row was deleted between enqueue and pickup. Drop silently.
    return;
  }
  const publishRow = publishRowResult[0]!;
  if (postResult.length === 0 || accountResult.length === 0) {
    // Post or account vanished — mark publish failed and don't retry.
    await markPublishFailed(publishRowId, 'missing_record', 'Post or account no longer exists');
    return;
  }
  const post = postResult[0]!;
  const account = accountResult[0]!;

  // 2. Idempotency: if this publish row already succeeded, return.
  if (publishRow.status === 'posted' && publishRow.externalPostId) {
    return;  // BullMQ marks the job complete; nothing to do.
  }

  // Stamp attempted_at + flip status to 'uploading' for UI visibility.
  await db.update(schema.socialPostPublishes)
    .set({ status: 'uploading', attemptedAt: new Date() })
    .where(eq(schema.socialPostPublishes.id, publishRowId));

  // 3. Decrypt tokens.
  let decryptedAccount: DecryptedSocialAccount;
  try {
    decryptedAccount = {
      ...account,
      accessToken:  decryptToken(account.accessToken),
      refreshToken: decryptTokenOrNull(account.refreshToken),
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    await markPublishFailed(publishRowId, 'token_decrypt', `Failed to decrypt stored tokens: ${msg}`);
    return;
  }

  // 4. Resolve publisher (mock if dev + no creds; throws in prod).
  let publisher: SocialPublisher;
  try {
    publisher = publisherFor(platform as Parameters<typeof publisherFor>[0]);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    await markPublishFailed(publishRowId, 'publisher_unavailable', msg);
    return;
  }

  // 5. Refresh tokens if they're about to expire.
  decryptedAccount = await maybeRefreshTokens(decryptedAccount, publisher);

  // 6. Publish.
  try {
    const result = await publisher.publish({
      post,
      account: decryptedAccount,
      videoUrl,
      idempotencyKey,
    });
    // Success — persist external ids.
    await db.update(schema.socialPostPublishes).set({
      status:            'posted',
      externalPostId:    result.externalPostId,
      externalPermalink: result.externalPermalink,
      postedAt:          new Date(),
      // Clear the user-retry counter on success so a later re-publish of
      // this same platform starts the escalation ladder fresh (mirrors
      // render_retry_count resetting on render success).
      manualRetryCount:  0,
    }).where(eq(schema.socialPostPublishes.id, publishRowId));

    // Update account last_used_at for UI freshness display.
    await db.update(schema.socialAccounts)
      .set({ lastUsedAt: new Date() })
      .where(eq(schema.socialAccounts.id, account.id));

    // Bookkeeping: set first_published_at on the post if this is the
    // first platform to land. Best-effort UPDATE … WHERE first_published_at IS NULL
    // is single-row and idempotent across concurrent publishers.
    await db.update(schema.socialPosts)
      .set({ firstPublishedAt: new Date() })
      .where(and(
        eq(schema.socialPosts.id, postId),
        isNull(schema.socialPosts.firstPublishedAt),
      ));

    // Flip the parent post.status when this was the last in-flight
    // publish. Read all rows after our just-completed update so we
    // include this one's new 'posted' state. The post moves to:
    //   • 'published'  — at least one platform succeeded AND no rows
    //                    still in a non-terminal state
    //   • 'failed'     — every platform terminal AND every one failed
    //   • (unchanged)  — some platforms still pending/uploading
    // The UI's RecentPostCard reads post.status to pick the badge,
    // so this is what flips "Publishing" → "Published" on the card.
    const siblingRows = await db.select({
      status: schema.socialPostPublishes.status,
    }).from(schema.socialPostPublishes).where(eq(schema.socialPostPublishes.postId, postId));
    const allTerminal = siblingRows.every(r => r.status === 'posted' || r.status === 'failed');
    if (allTerminal) {
      const anyPosted = siblingRows.some(r => r.status === 'posted');
      await db.update(schema.socialPosts)
        .set({ status: anyPosted ? 'published' : 'failed' })
        .where(eq(schema.socialPosts.id, postId));
    }
    return;
  } catch (err: unknown) {
    if (err instanceof PublishRetryError) {
      // Don't mark row failed yet — BullMQ will retry. Bump retry_count
      // for UI display purposes.
      await db.update(schema.socialPostPublishes).set({
        retryCount: publishRow.retryCount + 1,
        nextRetryAt: new Date(Date.now() + (err.retryAfterMs ?? 10_000)),
      }).where(eq(schema.socialPostPublishes.id, publishRowId));
      throw err;  // BullMQ catches and reschedules.
    }
    if (err instanceof PublishFatalError) {
      await markPublishFailed(publishRowId, err.code ?? 'publisher_fatal', err.message);
      return;  // Don't throw — BullMQ should not retry.
    }
    // Unknown error — treat as fatal so we don't burn quota retrying
    // a broken code path. Logged at warn level.
    const msg = err instanceof Error ? err.message : String(err);
    await markPublishFailed(publishRowId, 'unhandled', msg);
    return;
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────

async function markPublishFailed(
  publishRowId: string,
  code: string,
  message: string,
): Promise<void> {
  await db.update(schema.socialPostPublishes).set({
    status:       'failed',
    errorCode:    code,
    errorMessage: message,
  }).where(eq(schema.socialPostPublishes.id, publishRowId));
  // Mirror the success path's "is the parent post done?" check so a
  // post whose every platform fails actually transitions out of
  // 'publishing' — otherwise the landing-page card shows "Posting"
  // forever for an all-fail publish.
  const row = await db.select({
    postId: schema.socialPostPublishes.postId,
  }).from(schema.socialPostPublishes)
    .where(eq(schema.socialPostPublishes.id, publishRowId)).limit(1);
  if (row.length === 0) return;
  const postId = row[0]!.postId;
  const siblings = await db.select({
    status: schema.socialPostPublishes.status,
  }).from(schema.socialPostPublishes).where(eq(schema.socialPostPublishes.postId, postId));
  const allTerminal = siblings.every(r => r.status === 'posted' || r.status === 'failed');
  if (allTerminal) {
    const anyPosted = siblings.some(r => r.status === 'posted');
    await db.update(schema.socialPosts)
      .set({ status: anyPosted ? 'published' : 'failed' })
      .where(eq(schema.socialPosts.id, postId));
  }
}

/**
 * Refresh tokens if the account is within REFRESH_BUFFER_MS of expiry.
 * Uses a Redis single-flight lock so concurrent publishes for the
 * same account don't all call refresh simultaneously.
 *
 * Returns the (possibly-updated) decrypted account record. Throws
 * PublishFatalError(requiresReconnect) if refresh isn't supported
 * and the token has already expired.
 */
async function maybeRefreshTokens(
  account: DecryptedSocialAccount,
  publisher: SocialPublisher,
): Promise<DecryptedSocialAccount> {
  // No expiry stored = treated as non-expiring (some Meta long-lived
  // tokens). Skip refresh entirely.
  if (!account.tokenExpiresAt) return account;

  const msUntilExpiry = account.tokenExpiresAt.getTime() - Date.now();
  if (msUntilExpiry > REFRESH_BUFFER_MS) return account;

  // Refresh required. Check the publisher implements it.
  if (!publisher.refreshTokens) {
    if (msUntilExpiry <= 0) {
      throw new PublishFatalError(
        `Token expired and ${publisher.name} doesn't support refresh — agent must reconnect`,
        { code: 'token_expired_no_refresh', requiresReconnect: true },
      );
    }
    // Soon-to-expire but still valid. Proceed; next publish will hit
    // the no-refresh-supported branch above.
    return account;
  }

  // Acquire single-flight lock so 10 simultaneous publishes for this
  // account don't each call refresh in parallel.
  const lockKey = `oauth:refresh-lock:${account.agentId}:${account.platform}`;
  const redis = getRedisClient();
  const lockAcquired = await redis.set(lockKey, '1', 'EX', REFRESH_LOCK_TTL_SECONDS, 'NX');
  if (!lockAcquired) {
    // Another worker is refreshing right now. Wait briefly, then
    // re-read the account from DB to pick up the new tokens.
    await new Promise((r) => setTimeout(r, 1500));
    const refreshed = await db.select().from(schema.socialAccounts)
      .where(eq(schema.socialAccounts.id, account.id)).limit(1);
    if (refreshed.length === 0) {
      throw new PublishFatalError(
        'Account disappeared during token refresh',
        { code: 'account_gone' },
      );
    }
    return {
      ...refreshed[0]!,
      accessToken:  decryptToken(refreshed[0]!.accessToken),
      refreshToken: decryptTokenOrNull(refreshed[0]!.refreshToken),
    };
  }

  // We hold the lock — do the refresh.
  try {
    const refreshed: RefreshedTokens = await publisher.refreshTokens(account);
    await db.update(schema.socialAccounts).set({
      accessToken:    encryptToken(refreshed.accessToken),
      refreshToken:   encryptTokenOrNull(refreshed.refreshToken ?? null),
      tokenExpiresAt: refreshed.expiresAt ?? null,
    }).where(eq(schema.socialAccounts.id, account.id));
    return {
      ...account,
      accessToken:    refreshed.accessToken,
      refreshToken:   refreshed.refreshToken ?? null,
      tokenExpiresAt: refreshed.expiresAt ?? null,
    };
  } finally {
    // Release the lock. Best-effort — if it's already expired
    // (worker took longer than TTL) the no-op is fine.
    await redis.del(lockKey).catch(() => {});
  }
}
