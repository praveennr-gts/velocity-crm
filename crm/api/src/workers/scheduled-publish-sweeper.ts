/**
 * Scheduled-publish sweeper.
 *
 * Periodic in-process worker that scans social_posts for rows whose
 * scheduledAt has passed and fires the publish flow automatically.
 *
 * ── Why a sweeper instead of a BullMQ delayed job? ─────────────────
 *
 * BullMQ supports `delay` — and the user-driven `/publish` route uses
 * it for future-dated posts that an agent explicitly published. But:
 *
 *   • A render may not have finished by `scheduledAt`. With a delayed
 *     job, we'd have to decide-at-create-time and ignore the render
 *     state. The sweeper waits until renderedVideoUrl is populated.
 *
 *   • Agents reschedule. A delayed job would need cancel + re-enqueue
 *     on every PATCH of scheduledAt. The sweeper just queries the
 *     current value next tick.
 *
 *   • Restart-resilience. If the API restarted between scheduledAt
 *     and the delayed job firing, the work is lost. The sweeper
 *     picks it up on the very next tick.
 *
 * Trade-off: ~SWEEP_INTERVAL_MS of latency. With the default 30s
 * that's well below "anyone notices" granularity for scheduled posts.
 *
 * ── What it picks up ───────────────────────────────────────────────
 *
 * A post is "due to fire" when ALL of these are true:
 *   • scheduledAt IS NOT NULL AND scheduledAt <= NOW()
 *   • renderedVideoUrl IS NOT NULL              (video is ready)
 *   • status IN ('draft', 'scheduled')           (not yet fired)
 *   • deletedAt IS NULL
 *   • platforms is a non-empty array
 *   • no existing social_post_publishes rows    (no double-fire)
 *
 * The last guard is critical — if an agent manually clicked Publish
 * on a scheduled post, the publish rows already exist and BullMQ has
 * the jobs (possibly delayed). The sweeper must not duplicate them.
 *
 * ── Failure behavior ───────────────────────────────────────────────
 *
 * Per-post errors are logged but never re-thrown — one bad post must
 * not stop the sweeper from processing the rest. The next tick will
 * retry naturally (the row is still 'draft'/'scheduled' with no
 * publish rows).
 */

import { and, eq, isNull, isNotNull, lte, inArray, desc } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { enqueuePublish, PUBLISH_PRIORITY } from '../lib/social-publish-queue.js';
import { resolvePublicVideoUrl } from '../lib/public-video-url.js';
import { isPlatformLive, type SupportedPlatform } from '../lib/publishers/registry.js';

// Minimal logger surface we need — accepts either pino's Logger or
// Fastify's FastifyBaseLogger (which omits some pino extras the
// strict pino.Logger type carries). Keeps the import shallow.
interface MiniLogger {
  info:  (obj: object, msg?: string) => void;
  warn:  (obj: object, msg?: string) => void;
  error: (obj: object, msg?: string) => void;
  debug: (obj: object, msg?: string) => void;
}

const SUPPORTED_PLATFORMS: ReadonlySet<SupportedPlatform> = new Set([
  'instagram', 'facebook', 'tiktok', 'linkedin', 'youtube',
]);

const SWEEP_INTERVAL_MS = Number(process.env.SCHEDULED_PUBLISH_SWEEP_MS) || 30_000;

let _timer: NodeJS.Timeout | null = null;
let _inflight = false;
let _log: MiniLogger | null = null;

/**
 * Run one sweep pass. Exported for tests + manual triggers.
 *
 * Returns the number of posts processed (any status — not necessarily
 * successful). Used by tests; the running sweeper ignores the value.
 */
export async function sweepScheduledPublishes(log?: MiniLogger): Promise<number> {
  if (_inflight) return 0;
  _inflight = true;
  const logger = log ?? _log;

  let processed = 0;
  try {
    const now = new Date();

    // 1. Find candidate posts. Filtering on existence-of-publish-rows
    //    happens per-post below — doing it in SQL would need a NOT
    //    EXISTS subquery that Drizzle doesn't cleanly express. The
    //    extra round-trip per due post is fine; due posts are rare.
    const candidates = await db.select()
      .from(schema.socialPosts)
      .where(and(
        isNotNull(schema.socialPosts.scheduledAt),
        lte(schema.socialPosts.scheduledAt, now),
        isNotNull(schema.socialPosts.renderedVideoUrl),
        inArray(schema.socialPosts.status, ['draft', 'scheduled']),
        isNull(schema.socialPosts.deletedAt),
      ));

    for (const post of candidates) {
      try {
        await fireOnePost(post, logger);
        processed++;
      } catch (err) {
        logger?.error({ err, postId: post.id }, '[scheduled-publish-sweeper] failed to fire post');
        // Swallow — next tick will try again.
      }
    }
  } catch (err) {
    logger?.error({ err }, '[scheduled-publish-sweeper] sweep failed');
  } finally {
    _inflight = false;
  }
  return processed;
}

/**
 * Fire publish jobs for one post. Mirrors the POST /publish route
 * logic; kept inline (rather than refactoring the route) to avoid
 * destabilising the working publish path during the Phase A push.
 *
 * Steps:
 *   1. Read post.platforms (skip if empty — agent never selected any)
 *   2. Skip if publish rows already exist for this post
 *   3. For each platform: find the agent's connected account
 *   4. Insert one publish row per platform (status='pending')
 *   5. Enqueue one BullMQ job per row (delay=0 since we're firing now)
 *   6. Flip post.status to 'publishing'
 */
async function fireOnePost(
  post: typeof schema.socialPosts.$inferSelect,
  log?: MiniLogger | null,
): Promise<void> {
  // Narrow post.platforms (TEXT[] in the DB) down to the SupportedPlatform
  // union the registry + publishers operate on. Anything unknown gets
  // dropped here with a warn — it's a data-integrity signal rather than
  // something we want to silently propagate to the queue.
  const rawPlatforms = Array.isArray(post.platforms) ? (post.platforms as string[]) : [];
  const platforms: SupportedPlatform[] = [];
  for (const p of rawPlatforms) {
    if (SUPPORTED_PLATFORMS.has(p as SupportedPlatform)) {
      platforms.push(p as SupportedPlatform);
    } else {
      log?.warn({ postId: post.id, platform: p }, '[scheduled-publish-sweeper] unknown platform, dropping');
    }
  }
  if (platforms.length === 0) {
    log?.debug({ postId: post.id }, '[scheduled-publish-sweeper] no platforms, skipping');
    return;
  }

  // Skip if we already have publish rows. Could be from: (a) agent
  // manually clicked Publish; (b) previous sweeper tick already fired;
  // (c) a duplicate-tick race we lost. All three resolve to "leave it
  // alone".
  const existing = await db.select({ id: schema.socialPostPublishes.id })
    .from(schema.socialPostPublishes)
    .where(eq(schema.socialPostPublishes.postId, post.id))
    .limit(1);
  if (existing.length > 0) {
    log?.debug({ postId: post.id }, '[scheduled-publish-sweeper] publish rows exist, skipping');
    return;
  }

  // Resolve a public URL for the rendered MP4. Platforms fetch this
  // from their servers — must be reachable from the public internet.
  const publicVideoUrl = resolvePublicVideoUrl(post.renderedVideoUrl!);

  // Look up accounts. Skip platforms with no connected account — we
  // don't want a single missing IG connection to block FB / LinkedIn
  // from firing. The unconnected platform will sit unfired until the
  // agent connects it; we'll re-pick it up next tick if so.
  type Account = typeof schema.socialAccounts.$inferSelect;
  const accountByPlatform = new Map<string, Account>();
  for (const platform of platforms) {
    if (!isPlatformLive(platform)) {
      log?.warn({ postId: post.id, platform }, '[scheduled-publish-sweeper] platform not live, skipping');
      continue;
    }
    const accountRows = await db.select().from(schema.socialAccounts).where(and(
      eq(schema.socialAccounts.orgId, post.orgId),
      eq(schema.socialAccounts.agentId, post.agentId),
      eq(schema.socialAccounts.platform, platform),
      isNull(schema.socialAccounts.deletedAt),
      isNull(schema.socialAccounts.disconnectedAt),
    )).orderBy(desc(schema.socialAccounts.lastUsedAt)).limit(1);
    if (accountRows.length === 0) {
      log?.warn({ postId: post.id, platform }, '[scheduled-publish-sweeper] no connected account, skipping platform');
      continue;
    }
    accountByPlatform.set(platform, accountRows[0]!);
  }

  if (accountByPlatform.size === 0) {
    log?.warn({ postId: post.id }, '[scheduled-publish-sweeper] no usable platforms, leaving post for next tick');
    return;
  }

  // Insert publish rows + enqueue jobs.
  const inserts = Array.from(accountByPlatform.entries()).map(([platform, account]) => ({
    orgId:           post.orgId,
    agentId:         post.agentId,
    postId:          post.id,
    platform,
    socialAccountId: account.id,
    status:          'pending' as const,
  }));
  const insertedRows = await db.insert(schema.socialPostPublishes)
    .values(inserts)
    .returning();

  for (const row of insertedRows) {
    const account = accountByPlatform.get(row.platform)!;
    try {
      await enqueuePublish({
        publishRowId:   row.id,
        postId:         post.id,
        accountId:      account.id,
        platform:       row.platform,
        orgId:          post.orgId,
        agentId:        post.agentId,
        videoUrl:       publicVideoUrl,
        idempotencyKey: `${post.id}:${row.platform}:${account.id}`,
      }, {
        // Scheduled-driven, so yield to interactive clicks if both
        // hit the queue at the same tick.
        priority: PUBLISH_PRIORITY.BATCH,
      });
    } catch (err: any) {
      log?.error({ err, postId: post.id, publishRowId: row.id }, '[scheduled-publish-sweeper] enqueue failed');
      await db.update(schema.socialPostPublishes).set({
        status:       'failed',
        errorCode:    'enqueue_failed',
        errorMessage: err?.message ?? 'Redis unavailable',
      }).where(eq(schema.socialPostPublishes.id, row.id));
    }
  }

  await db.update(schema.socialPosts)
    .set({ status: 'publishing' })
    .where(eq(schema.socialPosts.id, post.id));

  log?.info({
    postId:    post.id,
    platforms: insertedRows.map(r => r.platform),
  }, '[scheduled-publish-sweeper] fired publish jobs');
}

/**
 * Start the periodic sweep. Idempotent. Boot from server.ts after
 * the publish worker so jobs start firing within the first tick.
 */
export function startScheduledPublishSweeper(log?: MiniLogger): void {
  if (_timer) return;
  _log = log ?? null;
  log?.info({ intervalMs: SWEEP_INTERVAL_MS }, '[scheduled-publish-sweeper] starting');

  // Run once at boot so a freshly-restarted API picks up overdue posts
  // immediately rather than waiting up to SWEEP_INTERVAL_MS.
  sweepScheduledPublishes(log).catch(err => log?.error({ err }, '[scheduled-publish-sweeper] initial sweep failed'));

  _timer = setInterval(() => {
    sweepScheduledPublishes(log).catch(err => log?.error({ err }, '[scheduled-publish-sweeper] sweep failed'));
  }, SWEEP_INTERVAL_MS);
}

/** Cleanly stop the sweeper. Idempotent. */
export function stopScheduledPublishSweeper(): void {
  if (_timer) clearInterval(_timer);
  _timer = null;
  _log = null;
}
