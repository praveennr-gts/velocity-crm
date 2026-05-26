/**
 * Render worker — long-running daemon that pulls jobs off the BullMQ
 * queue, runs Remotion, muxes audio, uploads to storage, and writes
 * the resulting URL back to the social_posts row.
 *
 * Lifecycle of one job:
 *   1. Pull job from queue (data: SocialPostJob payload)
 *   2. Fetch any local files needed (music from /static/music)
 *   3. Render silent MP4 via Remotion → /tmp/render-{id}.mp4
 *   4. ffmpeg-mux voice + music onto the silent MP4 → /tmp/final-{id}.mp4
 *   5. Upload to Storage backend (local or R2) → public URL
 *   6. UPDATE social_posts SET rendered_video_url = ?, updated_at = NOW()
 *   7. Remove temp files
 *
 * Errors at any step:
 *   • Retried automatically by BullMQ (up to 2 attempts with backoff)
 *   • After final failure, job moved to the dead-letter set; the
 *     existing 90-second "rendering" window on the card expires and
 *     the agent sees "Render didn't finish — Retry" with the existing
 *     UI we already built.
 *
 * Why this is a single-tenant worker (one job at a time):
 *   Each Remotion render burns ~all available CPU cores during its
 *   parallel frame phase. Running two renders concurrently in the
 *   same process would just thrash. To scale, run MULTIPLE worker
 *   containers — Docker handles the parallelism, not us.
 */

import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { promises as fs } from 'node:fs';
import { Worker, Job, Queue } from 'bullmq';
import IORedis from 'ioredis';
import { startHealthServer } from './health-server';
import pkg from 'pg';
const { Pool } = pkg;
import { renderSocialPost, closeBrowser } from './render-job';
import { muxAudio } from './audio-mux';
// Note: addMotionBlur() exists in ./audio-mux but is currently not
// invoked. The tblend filter degraded photo quality unacceptably (the
// averaging blurs not just fast motion but ALSO the photo details).
// Keeping the function in case we revisit with a better filter
// (e.g. minterpolate motion-aware blur) later.
import { pickBackend } from './storage';
import { preparePhotos } from './photo-cache';
import type { SocialPostProps } from './types';

// Canvas dimensions per aspect — duplicated from timing.ts to keep
// this module self-contained. Pre-resize photos to these dims so
// Chrome doesn't waste cycles decoding full-resolution CDN images.
const CANVAS_DIMS: Record<string, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '1:1':  { width: 1080, height: 1080 },
  '16:9': { width: 1920, height: 1080 },
};

// ── Job payload shape ───────────────────────────────────────────────
//
// What the API puts on the queue. The worker is intentionally
// stateless: everything it needs to render is in the payload, no
// extra lookups (except for the post row to write back to).
// API resolves photos/voice/music/overlays before enqueuing so the
// worker doesn't need to know about listings or Azure.

export interface SocialPostJob {
  postId: string;
  /** What the composition needs to render. */
  props: SocialPostProps;
  /** Optional voice URL (synthesized Azure WAV/MP3). null if no voice. */
  voiceSrc?: string | null;
  /** Optional music path inside the worker's filesystem (mounted from
   *  api's /app/static/music). null if no music. */
  musicSrc?: string | null;
  /** Linear gains (already mapped from agent's slider position by API). */
  voiceVolume?: number;
  musicVolume?: number;
}

// ── Init ────────────────────────────────────────────────────────────

const REDIS_URL = process.env.REDIS_URL ?? 'redis://redis:6379';
const QUEUE_NAME = process.env.RENDER_QUEUE_NAME ?? 'social-renders';
const PG_URL = process.env.DATABASE_URL;
if (!PG_URL) {
  console.error('[worker] DATABASE_URL is required');
  process.exit(1);
}

const pg = new Pool({ connectionString: PG_URL });
const storage = pickBackend();

const TMP_DIR = path.join(os.tmpdir(), 'velocity-render');
await fs.mkdir(TMP_DIR, { recursive: true });

// Log machine + tuning info at boot so deployment logs make it
// obvious what each worker is actually using. Useful for verifying
// that the auto-detected CPU count matches what you expect.
const _cpus = os.cpus();
const _workersPerHost = parseInt(process.env.RENDER_WORKERS_PER_HOST ?? '2', 10);
const _autoConc = Math.max(2, Math.floor(_cpus.length / Math.max(1, _workersPerHost)));
const _conc = process.env.RENDER_CONCURRENCY ? parseInt(process.env.RENDER_CONCURRENCY, 10) : _autoConc;
console.log(`[worker] starting — redis=${REDIS_URL} queue=${QUEUE_NAME} cpus=${_cpus.length} workers/host=${_workersPerHost} concurrency=${_conc}`);

// BullMQ requires the Redis connection to have specific settings for
// blocking commands. ioredis defaults are fine except maxRetriesPerRequest
// which BullMQ wants set to null so workers retry indefinitely on
// connection drops (otherwise a redis blip kills the worker process).
const connection = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
});

// ── The worker ─────────────────────────────────────────────────────

const worker = new Worker<SocialPostJob>(QUEUE_NAME, async (job: Job<SocialPostJob>) => {
  const { postId, props, voiceSrc, musicSrc, voiceVolume, musicVolume } = job.data;
  console.log(`[worker] job ${job.id} → post ${postId}: rendering ${props.photos.length} photos at ${props.aspectRatio}`);
  const t0 = Date.now();

  // Defense in depth — the DELETE route calls cancelRenderJobsForPostId
  // when an agent deletes a post, but there's a race window where this
  // worker may have already pulled the job from BullMQ before that
  // cancellation lands. Re-check the post's status here: if the row
  // is gone or soft-deleted, bail immediately and don't burn frames /
  // CPU / Shotstack credits on content the agent threw away.
  try {
    const r = await pg.query(
      `SELECT deleted_at FROM social_posts WHERE id = $1`,
      [postId],
    );
    if (r.rowCount === 0 || r.rows[0].deleted_at !== null) {
      console.log(`[worker] job ${job.id} → post ${postId} was deleted before render started — skipping`);
      return { skipped: true, reason: 'post-deleted' };
    }
  } catch (e) {
    // DB unreachable — don't fail the job over a pre-flight check.
    // If the post was actually deleted, the upload phase will hit
    // the same DB anyway and we'll just have wasted some CPU.
    console.warn(`[worker] job ${job.id} → deleted-check failed (continuing): ${(e as Error).message}`);
  }

  const silentMp4 = path.join(TMP_DIR, `silent-${postId}-${job.id}.mp4`);
  const finalMp4 = path.join(TMP_DIR, `final-${postId}-${job.id}.mp4`);
  // photoCache is set inside the try block; cleanup runs in finally
  // regardless of success/failure to release the local HTTP server.
  let photoCleanup: (() => Promise<void>) | null = null;

  try {
    // 0. Pre-fetch + resize photos to canvas dims. This drops the
    //    per-frame decode cost in Chrome (full-res Pexels JPEGs
    //    are ~12MP each; we shrink to ~2.5MP before Chrome sees them).
    //    The pre-fetch also parallelizes the network round-trips
    //    that would otherwise happen sequentially during the first
    //    frame's render.
    const dims = CANVAS_DIMS[props.aspectRatio];
    if (dims) {
      const prepared = await preparePhotos(
        props.photos,
        dims.width,
        dims.height,
        `${postId}-${job.id}`,
      );
      photoCleanup = prepared.cleanup;
      // Swap the CDN photo URLs for the local ones the composition
      // will actually fetch from. Everything else about props stays.
      props.photos = prepared.urls;
      console.log(`[worker] job ${job.id}: photos prepared (${prepared.urls.length} files)`);
    }

    // 1. Render silent MP4. Concurrency = number of parallel frame
    //    renderers. Higher = faster per-job, but workers on the same
    //    host compete for CPU — so we want
    //       N_workers × concurrency ≈ host_cpu_count
    //
    // RENDER_CONCURRENCY env wins if set explicitly. Otherwise we
    // auto-tune: take the host's CPU count and divide by the number
    // of workers we expect to share the host (RENDER_WORKERS_PER_HOST,
    // default 2). On a 32-core server with 4 workers, that's 8 cores
    // per worker = each render burns 8 cores in parallel for the
    // frame phase. On a 4-core dev laptop with 2 workers, that's 2
    // cores per worker — slower per render but the machine stays
    // responsive.
    const explicitConcurrency = process.env.RENDER_CONCURRENCY;
    const workersPerHost = parseInt(process.env.RENDER_WORKERS_PER_HOST ?? '2', 10);
    const totalCpus = os.cpus().length;
    const autoConcurrency = Math.max(2, Math.floor(totalCpus / Math.max(1, workersPerHost)));
    const renderConcurrency = explicitConcurrency
      ? parseInt(explicitConcurrency, 10)
      : autoConcurrency;
    // Progress reporting strategy:
    //   • Frame render covers 0-90% (the heavy work)
    //   • Mux covers 90-95%
    //   • Upload + DB write covers 95-100%
    // This shifts the "100% but still finalizing" feeling: users
    // see the bar move smoothly through real work phases instead of
    // hitting 100% and then waiting silently for 5s.
    //
    // Throttling: only push to BullMQ when the integer percent
    // actually changes. The naive version updated every frame
    // (~1224 writes per render). With the change-only throttle:
    // worst case ~90 writes per render (one per percent point).
    // 90%+ reduction in Redis traffic, with no perceptible UX
    // difference since the frontend polls at 2.5s intervals
    // anyway.
    let lastReportedPct = -1;
    const reportProgress = (pct: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      if (clamped !== lastReportedPct) {
        lastReportedPct = clamped;
        void job.updateProgress(clamped);
      }
    };
    await renderSocialPost({
      props,
      outputPath: silentMp4,
      concurrency: renderConcurrency,
      onProgress: (p) => {
        // Map frame progress 0-100% → 0-90% of overall.
        reportProgress((p.renderedFrames / p.totalFrames) * 90);
      },
    });
    const renderMs = Date.now() - t0;
    console.log(`[worker] job ${job.id}: remotion done in ${renderMs}ms`);

    // 2. Mux voice + music in (if any). Push to 95% before the call
    //    so the bar visibly moves into the "mux" phase; jumping to
    //    95% only after mux finishes would feel like a stall.
    reportProgress(92);
    await muxAudio({
      videoPath: silentMp4,
      outputPath: finalMp4,
      voiceSrc: voiceSrc ?? undefined,
      musicSrc: musicSrc ?? undefined,
      voiceVolume,
      musicVolume,
    });
    reportProgress(95);
    const muxMs = Date.now() - t0 - renderMs;
    console.log(`[worker] job ${job.id}: mux done in ${muxMs}ms`);

    // 3. Upload to storage. 95→99% while uploading; 100% reserved
    //    for "DB row updated, card flipping to play button."
    reportProgress(97);
    const key = `${postId}-${Date.now()}.mp4`;
    const { url } = await storage.upload(finalMp4, key);
    reportProgress(99);
    console.log(`[worker] job ${job.id}: uploaded → ${url}`);

    // 4. Write back to the post row. Same column the existing
    //    Shotstack callback updates, so the frontend polling that
    //    detects "rendered video appeared" just keeps working.
    // Reset render_retry_count on success so a later failed re-render
    // starts fresh from the 1st-attempt state in the card UI.
    await pg.query(
      `UPDATE social_posts
         SET rendered_video_url = $1,
             render_retry_count = 0,
             updated_at = now()
       WHERE id = $2 AND deleted_at IS NULL`,
      [url, postId],
    );
    reportProgress(100);
    console.log(`[worker] job ${job.id}: post ${postId} updated (${Date.now() - t0}ms total)`);

    return { url };
  } catch (err: any) {
    console.error(`[worker] job ${job.id} failed:`, err?.message ?? err);
    throw err; // bubble up so BullMQ retries / dead-letters
  } finally {
    // Always release the photo-cache temp dir + HTTP server first
    // so we don't leak the port + ~2MB of disk per job.
    if (photoCleanup) {
      try { await photoCleanup(); } catch { /* ignore */ }
    }
    // Clean up tmp files regardless of success. Skip errors — these
    // are best-effort and the OS will reap /tmp anyway.
    for (const p of [silentMp4, finalMp4]) {
      try { await fs.unlink(p); } catch { /* ignore */ }
    }
  }
}, {
  connection,
  // One render at a time per worker. Increase by running more worker
  // containers (Docker scales horizontally), not by raising concurrency
  // here — Remotion needs all CPU during the parallel frame phase.
  concurrency: 1,
});

// Lifetime counters surfaced via /metrics. Reset per-process.
const stats = { completed: 0, failed: 0 };
worker.on('completed', (job) => {
  stats.completed++;
  console.log(`[worker] ✓ job ${job.id} completed`);
});
worker.on('failed', (job, err) => {
  stats.failed++;
  console.error(`[worker] ✗ job ${job?.id} failed:`, err?.message);
});

// Health + metrics HTTP server. Docker healthcheck pings /health;
// monitoring pings /metrics for queue depth + per-worker counts.
// Disable by setting HEALTH_PORT=0 (e.g. in dev when port conflicts).
const HEALTH_PORT = parseInt(process.env.HEALTH_PORT ?? '8080', 10);
const queueRef = new Queue(QUEUE_NAME, { connection });
let healthServer: http.Server | null = null;
if (HEALTH_PORT > 0) {
  healthServer = startHealthServer({
    port: HEALTH_PORT,
    queue: queueRef,
    worker,
    getStats: () => stats,
  });
}

// Graceful shutdown — let in-flight jobs finish before exiting so we
// don't leave a post row stuck in "rendering" forever. Also closes
// the shared Chrome instance so we don't leak processes.
const shutdown = async () => {
  console.log('[worker] shutting down…');
  if (healthServer) await new Promise<void>((r) => healthServer!.close(() => r()));
  await worker.close();
  await queueRef.close();
  await closeBrowser();
  await connection.quit();
  await pg.end();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
