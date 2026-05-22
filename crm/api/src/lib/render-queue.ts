/**
 * BullMQ producer for the Remotion render pipeline.
 *
 * The render route calls enqueueRender() with everything the worker
 * needs to render a post — photos, overlays, voice/music URLs, volume
 * settings — and BullMQ stores the job in Redis. A worker container
 * (crm/render) pulls jobs from this queue and produces the MP4.
 *
 * This module replaces the direct Shotstack submission. Keep both
 * paths around behind a RENDER_ENGINE env flag so the cutover is
 * reversible without code changes:
 *   RENDER_ENGINE=remotion  → enqueue here (default after migration)
 *   RENDER_ENGINE=shotstack → use legacy submitRender() path
 *
 * Lazy initialization: we don't connect to Redis until the first
 * enqueueRender() call so dev environments without Redis configured
 * can still boot the API (renders just fail loudly at the call site).
 */

import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

export interface SocialPostJob {
  postId: string;
  props: {
    photos: string[];
    tone: 'energetic' | 'cinematic' | 'luxury';
    aspectRatio: '9:16' | '1:1' | '16:9';
    overlays: {
      status?: string;
      statusColor?: string;
      headline?: string;
      subhead?: string;
      beds?: number;
      baths?: number;
      sqft?: number;
      price?: string;
    };
    /** Debug: force every photo to one Ken Burns pattern (0-7).
     *  Set by the composer's P1-P8 test buttons. null/undefined =
     *  use RENDER_PATTERN_OVERRIDE env, then PATTERN_ORDER rotation. */
    patternOverride?: number | null;
  };
  voiceSrc?: string | null;
  musicSrc?: string | null;
  voiceVolume?: number;
  musicVolume?: number;
}

/** Job priority — lower number = higher priority. BullMQ scheduler
 *  picks lower numbers first. Use INTERACTIVE for renders triggered
 *  by an agent's CREATE/Retry click (agent is waiting) and BATCH for
 *  background work like nightly re-renders or batch publishing.
 *  Without priority, jobs run FIFO regardless of who's waiting. */
export const PRIORITY = {
  INTERACTIVE: 1,   // agent clicked CREATE / Retry — they're staring at it
  BATCH:       10,  // background re-renders, nightly jobs
} as const;

let _queue: Queue<SocialPostJob> | null = null;
let _connection: Redis | null = null;

function getQueue(): Queue<SocialPostJob> {
  if (_queue) return _queue;
  const url = process.env.REDIS_URL ?? 'redis://redis:6379';
  const name = process.env.RENDER_QUEUE_NAME ?? 'social-renders';
  _connection = new Redis(url, { maxRetriesPerRequest: null });
  _queue = new Queue<SocialPostJob>(name, { connection: _connection });
  return _queue;
}

/**
 * Enqueue a render job. Returns the BullMQ job id (also stored on the
 * post row's metadata for status lookups). The worker picks it up
 * asynchronously; this function returns as soon as the job is in
 * Redis (~5-20ms).
 *
 * Failure modes:
 *   • Redis unreachable → throws; route returns 503 to frontend
 *   • Queue paused / full → throws same way
 *
 * Retries are handled by BullMQ on the worker side (2 attempts with
 * exponential backoff). If the worker can't render after retries,
 * the post row stays without a renderedVideoUrl and the existing
 * 90-second "rendering" window expires, surfacing the "Retry render"
 * button to the agent.
 */
export async function enqueueRender(
  payload: SocialPostJob,
  options: { priority?: number } = {},
): Promise<string> {
  const queue = getQueue();
  const job = await queue.add('render', payload, {
    attempts: 2,
    backoff: { type: 'exponential', delay: 5_000 },
    // Lower priority value = run sooner. Default INTERACTIVE so the
    // agent's CREATE/Retry click jumps any background work in flight.
    priority: options.priority ?? PRIORITY.INTERACTIVE,
    // Discard the job from Redis after a day so the queue doesn't
    // grow unbounded. Workers update post rows directly anyway, so
    // job records are only useful for debugging.
    removeOnComplete: { age: 24 * 3600 },
    removeOnFail: { age: 7 * 24 * 3600 },
  });
  return job.id ?? '';
}

/**
 * Look up the latest render job for a given post and return its
 * progress + state. Used by the frontend to drive the per-card
 * progress percentage during rendering.
 *
 * Lookup strategy: scan the last 100 jobs across all relevant states
 * (active / waiting / delayed / failed / completed), filter by
 * payload.postId, pick the most recent by job timestamp. This is
 * fast because BullMQ stores jobs in Redis sorted sets — 100-job
 * scan is a single Redis call returning in <5ms.
 *
 * Returns null when no job exists (post never had a render queued,
 * OR the job aged out of the kept-history window — see
 * removeOnComplete in enqueueRender). Callers handle null by
 * falling back to elapsed-time display.
 *
 * BullMQ progress: stored as a number (0-100) when the worker calls
 * job.updateProgress(pct). We mirror that here — frontend can show
 * the percentage directly.
 */
export async function getRenderJobByPostId(
  postId: string,
): Promise<{ progress: number; state: string } | null> {
  try {
    const queue = getQueue();
    const jobs = await queue.getJobs(
      ['active', 'waiting', 'delayed', 'failed', 'completed'],
      0, 100,
    );
    const candidates = jobs.filter((j) => (j.data as SocialPostJob | undefined)?.postId === postId);
    if (candidates.length === 0) return null;
    // Most recent first by job timestamp (creation time in Redis).
    candidates.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
    const job = candidates[0]!;
    const state = await job.getState();
    const rawProgress = job.progress;
    const progress = typeof rawProgress === 'number' ? rawProgress : 0;
    return { progress, state };
  } catch {
    // Redis unreachable / job inspection failed — frontend falls
    // back to elapsed-time display, no user-facing failure.
    return null;
  }
}

/**
 * Cancel any pending or active render jobs for a given post. Called
 * by the DELETE /social-posts/:id route so a deleted post doesn't
 * keep burning CPU on a render the agent already discarded.
 *
 * Strategy:
 *   • Pull jobs in the cancellable states (active / waiting / delayed)
 *   • Filter to ones whose payload.postId matches
 *   • Call job.remove() on each — BullMQ's remove() works on active
 *     jobs too (it sets a flag the worker checks on its next yield
 *     point; the worker's bail-on-deleted-post check at job start
 *     handles the race where the worker had already pulled the job).
 *
 * Returns the number of jobs cancelled. Never throws — a Redis
 * outage just means the cancellation is best-effort, which matches
 * the pattern getRenderJobByPostId already uses.
 */
export async function cancelRenderJobsForPostId(postId: string): Promise<number> {
  try {
    const queue = getQueue();
    const jobs = await queue.getJobs(['active', 'waiting', 'delayed'], 0, 200);
    const targets = jobs.filter((j) => (j.data as SocialPostJob | undefined)?.postId === postId);
    let cancelled = 0;
    for (const job of targets) {
      try {
        await job.remove();
        cancelled++;
      } catch {
        // Job may have finished between our list and our remove —
        // ignore. The worker's deleted-post check handles the rest.
      }
    }
    return cancelled;
  } catch {
    return 0;
  }
}

/** Health check — return true if Redis is reachable. Used by /health. */
export async function checkQueueHealth(): Promise<boolean> {
  try {
    const q = getQueue();
    const client = await q.client as unknown as Redis;
    const pong = await client.ping();
    return pong === 'PONG';
  } catch {
    return false;
  }
}

/** Cleanly close connections on server shutdown. */
export async function closeRenderQueue(): Promise<void> {
  if (_queue) await _queue.close();
  if (_connection) await _connection.quit();
  _queue = null;
  _connection = null;
}
