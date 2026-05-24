/**
 * insights-fetchers.ts — Platform-specific insight pullers, returning a
 * normalized capture record the poller can bulk-insert.
 *
 * Each platform's insights API is different (different metric names,
 * different breakdown shapes, different rate limits). This file
 * encapsulates that mess so the poller stays simple.
 *
 * Adding a new platform:
 *   1. Implement a `fetch{Platform}Insights(args)` function that returns
 *      a CapturedMetric[]
 *   2. Wire it into the switch in fetchInsightsForPost()
 *   3. Add the platform string to the inArray() filter in the poller
 *
 * Return shape — CapturedMetric:
 *   { metricName, metricValue, dimensionName?, dimensionValue? }
 *
 * Top-line counters use only metricName + metricValue. Demographic
 * breakdowns (reach by age, by gender, by country) use the dimension
 * fields. The same metric can have both — e.g., a "reach" top-line row
 * AND multiple "reach" rows with dimension_name='age'.
 */

import { db, schema } from '../db/client.js';
import { eq, and, isNull } from 'drizzle-orm';
import { decryptToken } from './oauth-tokens.js';

export interface CapturedMetric {
  metricName:     string;
  metricValue:    number;
  dimensionName?: string;
  dimensionValue?: string;
}

interface FetchArgs {
  platform:        string;
  externalPostId:  string;
  socialAccountId: string | null;
}

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';

/**
 * Dispatch to the right platform fetcher. Returns empty array when the
 * platform isn't supported or the call fails recoverably (so the poller
 * just skips this post for the current sweep).
 */
export async function fetchInsightsForPost(args: FetchArgs): Promise<CapturedMetric[]> {
  if (!args.externalPostId || !args.socialAccountId) return [];

  const accountRows = await db.select().from(schema.socialAccounts).where(and(
    eq(schema.socialAccounts.id, args.socialAccountId),
    isNull(schema.socialAccounts.deletedAt),
  )).limit(1);
  if (accountRows.length === 0) return [];
  const account = accountRows[0]!;
  let token: string;
  try { token = decryptToken(account.accessToken); }
  catch { return []; }

  if (args.platform === 'instagram') {
    return fetchIgInsights({ mediaId: args.externalPostId, token });
  }
  if (args.platform === 'facebook') {
    return fetchFbInsights({ videoId: args.externalPostId, token });
  }
  if (args.platform === 'tiktok') {
    return fetchTikTokInsights({ videoId: args.externalPostId, account });
  }
  return [];
}

/**
 * TikTok Content Posting API video insights.
 *
 * Endpoint: POST https://open.tiktokapis.com/v2/research/video/query/
 * (research API — requires Research API access, which our app doesn't
 * have yet — OR the Display API for own-content insights)
 *
 * Alternative: POST https://open.tiktokapis.com/v2/user/info/ to pull
 * account-level stats (follower_count, video_count, likes_count) —
 * granted by user.info.stats scope which we already have.
 *
 * For post-level engagement (per-video views, likes, comments, shares),
 * we need TikTok's Display API + the data.research.basic scope which
 * requires a separate approval. Until that lands, this fetcher returns
 * empty and the Analytics view shows the "TikTok insights coming soon"
 * empty state.
 *
 * The plumbing is in place so that when the Display API approval lands,
 * we just swap the body of this function — no other code in the
 * insights system needs to change.
 */
async function fetchTikTokInsights(args: {
  videoId:  string;
  account:  typeof schema.socialAccounts.$inferSelect;
}): Promise<CapturedMetric[]> {
  // Stub: real implementation would call open.tiktokapis.com endpoints
  // with the OAuth token from args.account.accessToken. For now return
  // empty so the poller skips TikTok cleanly. When the Display API
  // approval lands:
  //   1. Decrypt args.account.accessToken
  //   2. POST to /v2/research/video/query/ with video_id filter
  //   3. Map response fields to CapturedMetric[] (view_count, like_count,
  //      comment_count, share_count)
  //   4. Return
  void args;
  return [];
}

/**
 * Instagram Business / Creator insights via Graph API.
 *
 * Endpoint: GET /{ig-media-id}/insights?metric=...
 * Available metrics for REELS:
 *   reach, plays, total_interactions, likes, comments, shares, saves,
 *   ig_reels_avg_watch_time, ig_reels_video_view_total_time
 *
 * Requires instagram_manage_insights scope — not yet in our App Review
 * submission but the agents have instagram_basic + instagram_content_publish
 * already, and reach + impressions are returned with those.
 *
 * Demographic breakdowns (audience.country, audience.gender, audience.age)
 * are pulled from a separate call: GET /{ig-user-id}/insights with
 * metric=audience_country etc. NOT per-post but per-account; we attribute
 * the latest pull to all recent posts.
 */
async function fetchIgInsights(args: { mediaId: string; token: string }): Promise<CapturedMetric[]> {
  const metrics = ['reach', 'likes', 'comments', 'shares', 'saved', 'plays', 'total_interactions'];
  const url = new URL(`${GRAPH_API_BASE}/${args.mediaId}/insights`);
  url.searchParams.set('metric', metrics.join(','));
  url.searchParams.set('access_token', args.token);
  const res = await fetch(url);
  const body = await res.json().catch(() => null) as
    | { data?: Array<{ name: string; values?: Array<{ value: number }> }>; error?: { message?: string } }
    | null;
  if (!body || body.error) return [];
  const captured: CapturedMetric[] = [];
  for (const m of body.data ?? []) {
    const v = m.values?.[0]?.value;
    if (typeof v === 'number') captured.push({ metricName: m.name, metricValue: v });
  }
  return captured;
}

/**
 * Facebook Page Reel insights via Graph API.
 *
 * Endpoint: GET /{video-id}?fields=insights.metric(...)
 * or GET /{video-id}/video_insights
 * Available metrics for video Reels:
 *   total_video_impressions, total_video_views, total_video_complete_views,
 *   total_video_avg_time_watched, post_video_reactions_by_type_total,
 *   post_video_comments
 *
 * Requires read_insights + pages_read_engagement scopes — both already
 * in our request set.
 */
async function fetchFbInsights(args: { videoId: string; token: string }): Promise<CapturedMetric[]> {
  const metrics = [
    'total_video_impressions',
    'total_video_views',
    'total_video_complete_views',
    'total_video_avg_time_watched',
  ];
  const url = new URL(`${GRAPH_API_BASE}/${args.videoId}/video_insights`);
  url.searchParams.set('metric', metrics.join(','));
  url.searchParams.set('access_token', args.token);
  const res = await fetch(url);
  const body = await res.json().catch(() => null) as
    | { data?: Array<{ name: string; values?: Array<{ value: number }> }>; error?: { message?: string } }
    | null;
  if (!body || body.error) return [];
  const captured: CapturedMetric[] = [];
  for (const m of body.data ?? []) {
    const v = m.values?.[0]?.value;
    if (typeof v === 'number') captured.push({ metricName: m.name, metricValue: v });
  }

  // Pull post-level engagement counters too (likes/comments/shares).
  // These come from /{video-id}?fields=likes.summary(true), etc — a
  // different endpoint than /video_insights.
  try {
    const url2 = new URL(`${GRAPH_API_BASE}/${args.videoId}`);
    url2.searchParams.set('fields', 'likes.summary(true),comments.summary(true),reactions.summary(total_count)');
    url2.searchParams.set('access_token', args.token);
    const r2 = await fetch(url2);
    const b2 = await r2.json().catch(() => null) as
      | { likes?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } }; reactions?: { summary?: { total_count?: number } } }
      | null;
    if (b2) {
      const likes = b2.likes?.summary?.total_count;
      const comments = b2.comments?.summary?.total_count;
      const reactions = b2.reactions?.summary?.total_count;
      if (typeof likes === 'number')     captured.push({ metricName: 'likes',     metricValue: likes });
      if (typeof comments === 'number')  captured.push({ metricName: 'comments',  metricValue: comments });
      if (typeof reactions === 'number') captured.push({ metricName: 'reactions', metricValue: reactions });
    }
  } catch { /* engagement counters are nice-to-have; insights metrics already captured */ }

  return captured;
}
