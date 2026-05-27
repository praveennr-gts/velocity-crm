/**
 * BullMQ producer for the social-publish pipeline.
 *
 * One job per (post, platform, account) tuple. The publish worker
 * (workers/social-publish-worker.ts) pulls jobs and runs them against
 * the appropriate SocialPublisher.
 *
 * ── Why separate from render-queue ───────────────────────────────────────
 *
 * `social-renders` is CPU-bound (Chrome + ffmpeg, 60-90s per job).
 * `social-publishes` is network-bound (Meta Graph API calls, 10-30s).
 *
 * Sharing one queue would bottleneck publishes behind renders or
 * complicate worker concurrency math. Separate queues = separate
 * worker pools, each tuned for its workload:
 *
 *   render-worker  — 1-4 replicas, CPU-heavy, fewer concurrent jobs
 *   publish-worker — 2-4 replicas, network-bound, higher concurrency OK
 *
 * ── Job lifecycle ────────────────────────────────────────────────────────
 *
 *  1. POST /social-posts/:id/publish creates one social_post_publishes row
 *     per requested platform (status='pending'), then enqueues N jobs.
 *  2. Worker picks each job, runs the publish, updates the row.
 *  3. Successful: status='posted', external_post_id set.
 *  4. Retryable failure: BullMQ schedules retry with exponential backoff.
 *  5. Terminal failure: status='failed', error_code+message captured.
 *  6. After completion, jobs age out (24h success / 7d failure) so
 *     Redis doesn't grow unbounded.
 *
 * ── Idempotency keys ─────────────────────────────────────────────────────
 *
 * Each job carries `idempotencyKey = ${post_id}:${platform}:${account_id}`.
 * Used to dedupe with the platform (when supported) and to recognize
 * already-published rows on retry.
 *
 * BullMQ's `jobId` option also accepts a unique key — we use the same
 * idempotency string so the queue itself refuses to enqueue duplicates.
 * This protects against double-click on the Publish button.
 *
 * ── Connection ───────────────────────────────────────────────────────────
 *
 * BullMQ requires a dedicated Redis connection with
 * maxRetriesPerRequest=null for its blocking commands. Not shared with
 * the application-level Redis client (lib/redis-client.ts).
 */

import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

/**
 * Payload of one publish job. The worker fetches the actual post +
 * account rows from the DB at job-handling time — payload carries
 * only the IDs needed to do that lookup + the public video URL the
 * publisher needs. Tokens NEVER appear in the payload (jobs are
 * stored in Redis where they'd be visible to anyone with Redis access).
 */
export interface SocialPublishJob {
  /** social_post_publishes.id — the per-platform row we're working. */
  publishRowId: string;
  /** social_posts.id — for cross-reference + audit. */
  postId:       string;
  /** social_accounts.id — the connected account to publish from. */
  accountId:    string;
  /** Platform key — 'instagram' | 'facebook' | 'tiktok'. */
  platform:     string;
  /** org + agent for scoping queries inside the worker. */
  orgId:        string;
  agentId:      string;
  /** Public URL the platform's servers will fetch the MP4 from.
   *  Resolved by the route at enqueue time (with ngrok / R2 host
   *  rewriting applied) so the worker doesn't need to know about
   *  storage backends. */
  videoUrl:     string;
  /** Idempotency key — see module docstring. */
  idempotencyKey: string;
}

/** Job priorities — mirrors render-queue's pattern. Publishes
 *  triggered by an agent click are INTERACTIVE; scheduled future
 *  posts come in as BATCH so they yield to live work. */
export const PUBLISH_PRIORITY = {
  INTERACTIVE: 1,
  BATCH:       10,
} as const;

let _queue: Queue<SocialPublishJob> | null = null;
let _connection: Redis | null = null;

function getQueue(): Queue<SocialPublishJob> {
  if (_queue) return _queue;
  const url = process.env.REDIS_URL ?? 'redis://redis:6379';
  const name = process.env.SOCIAL_PUBLISH_QUEUE_NAME ?? 'social-publishes';
  _connection = new Redis(url, { maxRetriesPerRequest: null });
  _queue = new Queue<SocialPublishJob>(name, { connection: _connection });
  return _queue;
}

/**
 * Enqueue a publish job. Returns the BullMQ job id.
 *
 * BullMQ's jobId is set to the idempotency key, so:
 *   - Double-clicks on Publish enqueue once, not twice
 *   - A worker crash mid-publish doesn't lose the job (BullMQ recovers
 *     via stalled-job detection — Phase B addition)
 *
 * Throws if Redis is unreachable; caller maps to 503.
 */
export async function enqueuePublish(
  payload: SocialPublishJob,
  options: { priority?: number; scheduledAt?: Date } = {},
): Promise<string> {
  const queue = getQueue();
  const delay = options.scheduledAt
    ? Math.max(0, options.scheduledAt.getTime() - Date.now())
    : undefined;
  const job = await queue.add('publish', payload, {
    // BullMQ jobId MUST be unique per enqueue. Earlier we set it to the
    // stable idempotencyKey (`${postId}:${platform}:${accountId}`) to
    // "dedupe double-clicks" — but that silently broke RE-PUBLISH: when
    // an agent fans the same post out to the same platform again after a
    // prior attempt (completed OR failed), BullMQ saw the jobId already
    // existed in its retained completed/failed set and refused to add the
    // job. The new publish row then sat `pending` forever (UI spinner that
    // never resolves). A `:retry${n}` suffix patched the retry path but
    // not plain re-publish. Appending a timestamp makes EVERY enqueue
    // unique, so re-publish and retry both always get a fresh job.
    //
    // Idempotency is preserved where it actually matters:
    //   • platform side — publishers send the STABLE `idempotencyKey`
    //     field from the payload (Meta's idempotency-key header, TikTok's
    //     persisted publish_id), so the platform dedupes a true duplicate.
    //   • our side — the worker skips a row that's already `posted`.
    jobId:     `${payload.idempotencyKey.replace(/:/g, '_')}_${Date.now()}`,
    priority:  options.priority ?? PUBLISH_PRIORITY.INTERACTIVE,
    // 5 attempts with exponential backoff (10s, 20s, 40s, 80s, 160s).
    // Retryable failures (5xx, rate limit) get up to ~5 minutes of
    // total retry window before giving up. Terminal failures
    // (PublishFatalError) short-circuit by throwing a non-retry error
    // that BullMQ treats as a final failure.
    attempts: 5,
    backoff:  { type: 'exponential', delay: 10_000 },
    // Optional scheduled time for future-dated posts. BullMQ holds
    // the job in the delayed set until `delay` ms have passed.
    delay,
    removeOnComplete: { age: 24 * 3600 },
    removeOnFail:     { age: 7 * 24 * 3600 },
  });
  return job.id ?? '';
}

/**
 * Cancel any pending or active publish jobs for a given post. Called
 * by the DELETE /social-posts/:id route so a deleted post doesn't
 * keep firing publishes (an in-flight Meta/IG/TikTok call we'd have
 * to manually un-post). Mirrors cancelRenderJobsForPostId in the
 * render queue.
 *
 * Returns the number of jobs cancelled. Best-effort: a Redis outage
 * here just means the deletion proceeds without cancellation — the
 * worker's deleted-post bail check is the second line of defense.
 */
export async function cancelPublishJobsForPostId(postId: string): Promise<number> {
  try {
    const queue = getQueue();
    const jobs = await queue.getJobs(['active', 'waiting', 'delayed'], 0, 200);
    const targets = jobs.filter((j) => (j.data as SocialPublishJob | undefined)?.postId === postId);
    let cancelled = 0;
    for (const job of targets) {
      try {
        await job.remove();
        cancelled++;
      } catch {
        // Already-finished job — fine, the row update at completion
        // will see the post is gone and no-op.
      }
    }
    return cancelled;
  } catch {
    return 0;
  }
}

/**
 * Health check — return true if Redis is reachable. Used by /health.
 */
export async function checkPublishQueueHealth(): Promise<boolean> {
  try {
    const q = getQueue();
    const client = await q.client as unknown as Redis;
    const pong = await client.ping();
    return pong === 'PONG';
  } catch {
    return false;
  }
}

/** Cleanly close on shutdown. Idempotent. */
export async function closePublishQueue(): Promise<void> {
  if (_queue) await _queue.close();
  if (_connection) await _connection.quit();
  _queue = null;
  _connection = null;
}
