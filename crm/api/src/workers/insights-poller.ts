/**
 * insights-poller.ts — Periodic poller that pulls per-post engagement
 * metrics from each platform's insights API and writes them to
 * social_post_insights.
 *
 * Cadence:
 *   • Posts < 24h old → poll every hour (engagement velocity is highest
 *     in the first day; we want fine-grained data for the hourly chart)
 *   • Posts 24h–30d old → poll every 6 hours (slower update cadence
 *     since the daily chart uses 1-day buckets)
 *   • Posts > 30d old → stop polling (most platforms' insights APIs
 *     return stale data beyond that, and the analytics view doesn't
 *     show data older than 30 days by default)
 *
 * Resilience:
 *   • Per-post errors are caught and logged; one bad token doesn't stop
 *     the whole sweep.
 *   • Expired tokens log a warning but don't crash — the agent will see
 *     "Insights unavailable" in the UI and can reconnect.
 *   • Platform-specific fetchers live in lib/insights-fetchers.ts so
 *     adding TikTok analytics later is a self-contained change.
 *
 * Idempotency:
 *   • Each captured value is a new row (we don't dedupe). The API
 *     read-path uses the latest row per (post, platform, metric) for
 *     the headline KPIs, so duplicate captures within the same hour
 *     just mean the chart has slightly more granular data.
 *   • If we ever need to clean up old rows for storage, a separate
 *     pruner can collapse to one row per day for posts > 7 days old.
 */

import { sql, and, eq, isNull, gte, inArray } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { fetchInsightsForPost } from '../lib/insights-fetchers.js';

interface MiniLogger {
  info:  (...args: unknown[]) => void;
  warn:  (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

// 1h cadence on the high-resolution poll. The low-resolution (6h) tier
// piggybacks on the same scheduler — we just check whether each post
// needs a refresh based on its age + last capture time.
const POLL_INTERVAL_MS = 60 * 60 * 1000;

const HIGH_RES_AGE_MS  = 24 * 60 * 60 * 1000;   // < 24h → hourly polls
const POLLING_HORIZON  = 30 * 24 * 60 * 60 * 1000; // > 30d → stop polling
const LOW_RES_PERIOD   = 6 * 60 * 60 * 1000;    // 6h gap between low-res polls

let _timer: NodeJS.Timeout | null = null;
let _log: MiniLogger | null = null;

/**
 * Run one sweep: find all posts that need a refresh, fetch insights for
 * each, write rows. Errors per post are swallowed so a single failing
 * post doesn't block the whole sweep.
 */
export async function pollInsights(log?: MiniLogger): Promise<void> {
  const lg = log ?? _log;
  const startedAt = Date.now();
  const cutoffPolling = new Date(Date.now() - POLLING_HORIZON);

  // Find candidate publishes: posted (i.e., we have an external_post_id
  // to query against the platform), not too old to poll, and on a
  // platform we know how to pull insights for.
  const rows = await db.select({
    publishId:        schema.socialPostPublishes.id,
    postId:           schema.socialPostPublishes.postId,
    orgId:            schema.socialPostPublishes.orgId,
    platform:         schema.socialPostPublishes.platform,
    externalPostId:   schema.socialPostPublishes.externalPostId,
    socialAccountId:  schema.socialPostPublishes.socialAccountId,
    postedAt:         schema.socialPostPublishes.postedAt,
  }).from(schema.socialPostPublishes).where(and(
    eq(schema.socialPostPublishes.status, 'posted'),
    gte(schema.socialPostPublishes.postedAt, cutoffPolling),
    inArray(schema.socialPostPublishes.platform, ['instagram', 'facebook', 'tiktok']),
  ));

  if (rows.length === 0) {
    lg?.info('[insights-poller] sweep: no candidate posts');
    return;
  }

  // For each post we may have already captured insights recently. Pull
  // the most recent captured_at per (post, platform) to decide whether
  // this row needs a refresh.
  const lastCaptures = await db.execute<{ post_id: string; platform: string; last_captured: Date }>(
    sql`SELECT post_id, platform, MAX(captured_at) AS last_captured
        FROM social_post_insights
        WHERE post_id IN (${sql.join(rows.map(r => sql`${r.postId}`), sql`, `)})
        GROUP BY post_id, platform`,
  );
  const lastByKey = new Map<string, Date>();
  for (const r of lastCaptures.rows ?? []) {
    lastByKey.set(`${r.post_id}::${r.platform}`, new Date(r.last_captured));
  }

  let polledCount = 0;
  let skippedCount = 0;
  let errorCount = 0;

  for (const row of rows) {
    const ageMs = row.postedAt ? Date.now() - row.postedAt.getTime() : 0;
    const isHighRes = ageMs < HIGH_RES_AGE_MS;
    const minGap = isHighRes ? POLL_INTERVAL_MS : LOW_RES_PERIOD;
    const lastCap = lastByKey.get(`${row.postId}::${row.platform}`);
    if (lastCap && Date.now() - lastCap.getTime() < minGap) {
      skippedCount++;
      continue;
    }

    try {
      const captured = await fetchInsightsForPost({
        platform:        row.platform,
        externalPostId:  row.externalPostId ?? '',
        socialAccountId: row.socialAccountId ?? null,
      });
      if (captured.length === 0) {
        skippedCount++;
        continue;
      }
      // Bulk-insert. Single transaction per post — if the insert fails
      // the partial data isn't visible to the read path until next sweep.
      await db.insert(schema.socialPostInsights).values(captured.map(c => ({
        orgId:          row.orgId,
        postId:         row.postId,
        platform:       row.platform,
        metricName:     c.metricName,
        metricValue:    String(c.metricValue),
        dimensionName:  c.dimensionName ?? null,
        dimensionValue: c.dimensionValue ?? null,
      })));
      polledCount++;
    } catch (err: any) {
      errorCount++;
      lg?.warn(`[insights-poller] post ${row.postId} ${row.platform} failed: ${err?.message ?? err}`);
    }
  }

  const ms = Date.now() - startedAt;
  lg?.info(`[insights-poller] sweep: polled=${polledCount} skipped=${skippedCount} errors=${errorCount} (${ms}ms)`);
}

/**
 * Start the poller. Idempotent — calling twice is a no-op. Mirrors the
 * scheduled-publish-sweeper's lifecycle so server.ts can boot both the
 * same way.
 */
export function startInsightsPoller(log?: MiniLogger): void {
  if (_timer) return;
  _log = log ?? null;
  log?.info({ intervalMs: POLL_INTERVAL_MS }, '[insights-poller] starting');

  // Run once at boot so freshly-restarted API picks up overdue polls
  // immediately rather than waiting up to POLL_INTERVAL_MS.
  pollInsights(log).catch(err => log?.error({ err }, '[insights-poller] initial sweep failed'));

  _timer = setInterval(() => {
    pollInsights(log).catch(err => log?.error({ err }, '[insights-poller] sweep failed'));
  }, POLL_INTERVAL_MS);
}

/** Cleanly stop the poller. Idempotent. */
export function stopInsightsPoller(): void {
  if (_timer) clearInterval(_timer);
  _timer = null;
  _log = null;
}
