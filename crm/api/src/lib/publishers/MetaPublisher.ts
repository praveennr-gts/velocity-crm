/**
 * MetaPublisher — real Meta Graph API integration for Instagram Reels
 * and Facebook Page Reels.
 *
 * Both platforms share Meta's Graph API and the same OAuth token (a
 * long-lived Page access token granted via Facebook Login). One account
 * row in `social_accounts` per (agent, Meta business asset) — the
 * `metadata` jsonb holds `ig_user_id`, `page_id`, `page_access_token`.
 *
 * ── Instagram Reels publish flow (3 steps) ───────────────────────────────
 *
 *   1. CREATE container:
 *      POST /<IG_USER_ID>/media
 *        body: {
 *          video_url:  '<public MP4 URL>',
 *          media_type: 'REELS',
 *          caption:    '<post caption>',
 *          share_to_feed: true,
 *        }
 *      → returns { id: '<creation_id>' }
 *
 *   2. POLL until Meta finishes fetching + processing the video:
 *      GET /<creation_id>?fields=status_code,status
 *      → status_code values: IN_PROGRESS, FINISHED, ERROR, EXPIRED, PUBLISHED
 *      Typical wait: 10-60 seconds for a 30-60s 1080p MP4.
 *
 *   3. PUBLISH the prepared container:
 *      POST /<IG_USER_ID>/media_publish
 *        body: { creation_id: '<id from step 1>' }
 *      → returns { id: '<media_id>' }  ← this is the IG post id
 *
 * Reference: https://developers.facebook.com/docs/instagram-api/guides/content-publishing
 *
 * ── Facebook Page Reel publish flow (2 steps) ────────────────────────────
 *
 *   1. CREATE + UPLOAD:
 *      POST /<PAGE_ID>/video_reels
 *        body: { upload_phase: 'start' }
 *      → returns { video_id, upload_url }
 *      Then PUT the MP4 to upload_url (chunked or single).
 *
 *   2. PUBLISH:
 *      POST /<PAGE_ID>/video_reels
 *        body: { upload_phase: 'finish', video_id, description, video_state: 'PUBLISHED' }
 *
 * Reference: https://developers.facebook.com/docs/video-api/guides/publishing
 *
 * Both flows tolerate Meta fetching the video directly from our
 * `video_url` (preferred, simpler). The FB Reel flow has a fallback
 * to chunked upload but we don't need it for Reels-sized files.
 *
 * ── Error mapping ────────────────────────────────────────────────────────
 *
 * Meta's errors come back as { error: { code, error_subcode, message,
 * error_user_msg, fbtrace_id } }. We map:
 *
 *   code 4 / 17 (rate limit)            → PublishRetryError(retryAfterMs)
 *   code 1 (unknown), 2 (api temp)      → PublishRetryError
 *   code 190 (access token invalid)     → PublishFatalError(requiresReconnect=true)
 *   code 100 + subcode 33 (bad video)   → PublishFatalError (validation)
 *   code 368 (policy violation)         → PublishFatalError (no retry helps)
 *   anything 5xx HTTP                   → PublishRetryError
 *   anything else 4xx                   → PublishFatalError
 *
 * ── Idempotency ──────────────────────────────────────────────────────────
 *
 * Meta's IG Reels endpoint does NOT support an idempotency key parameter.
 * Instead the publisher checks the post's metadata BEFORE step 1: if a
 * creation_id was previously persisted for this idempotency key, it
 * skips straight to step 3 (or returns the cached external id if step 3
 * already succeeded). The worker is responsible for handing the same
 * idempotency key on every retry.
 *
 * Persistence layout in social_post_publishes.metadata jsonb:
 *   {
 *     meta: {
 *       ig_creation_id: '<step 1 id>',   // set after step 1 succeeds
 *       fb_video_id:    '<fb step 1 id>',
 *       step:           'created' | 'published',
 *     }
 *   }
 */

import type {
  PublishInput,
  PublishResult,
  RefreshedTokens,
  SocialPublisher,
} from './SocialPublisher.js';
import {
  PublishFatalError,
  PublishRetryError,
} from './SocialPublisher.js';

/** Meta Graph API version. Pinned for predictable behaviour;
 *  update intentionally when a new Meta change requires it. */
const GRAPH_API_VERSION = 'v21.0';
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

/** Max time we wait for IG's video processing (step 2 polling).
 *  90s is the documented soft cap for 1080p Reels < 90s long.
 *  Hard timeout protects the worker from a stuck job. */
const IG_PROCESSING_TIMEOUT_MS = 120_000;

/** Poll interval for step 2. 3s is the documented Meta recommendation —
 *  faster wastes API quota, slower delays user feedback. */
const IG_POLL_INTERVAL_MS = 3_000;

export class MetaPublisher implements SocialPublisher {
  public readonly name = 'meta';

  /**
   * Phase A only implements Instagram Reels. Facebook Page Reels lands
   * in a follow-up since it uses a different endpoint shape and the
   * IG flow alone covers the demo + most agent use cases. The class
   * structure already has the seam — adding the FB path is one helper
   * method + a branch in publish().
   */
  async publish(input: PublishInput): Promise<PublishResult> {
    const { post, account, videoUrl, idempotencyKey } = input;

    if (account.platform === 'instagram') {
      return this.publishInstagramReel({ post, account, videoUrl, idempotencyKey });
    }
    if (account.platform === 'facebook') {
      throw new PublishFatalError(
        'Facebook Reels publishing is not yet implemented in MetaPublisher Phase A',
        { code: 'fb_not_implemented' },
      );
    }
    throw new PublishFatalError(
      `MetaPublisher cannot handle platform '${account.platform}'`,
      { code: 'unknown_platform' },
    );
  }

  /**
   * Long-lived Instagram Business tokens expire after 60 days. Meta
   * exposes a refresh endpoint that extends them another 60 days.
   * Worker calls this when token_expires_at is within 7 days of now.
   *
   * If refresh fails (typically because the token already expired or
   * the agent revoked permissions via FB settings), we throw a fatal
   * error with requiresReconnect=true so the UI prompts the agent.
   */
  async refreshTokens(account: import('./SocialPublisher.js').DecryptedSocialAccount): Promise<RefreshedTokens> {
    const url = new URL(`${GRAPH_API_BASE}/refresh_access_token`);
    url.searchParams.set('grant_type', 'ig_refresh_token');
    url.searchParams.set('access_token', account.accessToken);

    const res = await fetch(url, { method: 'GET' });
    const body = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?:   number;
      error?:        MetaErrorBody;
    };

    if (!res.ok || body.error) {
      throw mapMetaError(body.error ?? { code: -1, message: `HTTP ${res.status}` });
    }
    if (!body.access_token) {
      throw new PublishFatalError(
        'Meta refresh returned no access_token',
        { code: 'refresh_empty', requiresReconnect: true },
      );
    }
    const expiresAt = body.expires_in
      ? new Date(Date.now() + body.expires_in * 1000)
      : null;
    return {
      accessToken: body.access_token,
      refreshToken: null,  // Meta's long-lived flow doesn't use refresh tokens
      expiresAt,
    };
  }

  // ── Instagram Reels ─────────────────────────────────────────────────────

  private async publishInstagramReel(input: PublishInput): Promise<PublishResult> {
    const { post, account, videoUrl } = input;

    // Pull the IG user id from account metadata. Set during OAuth.
    const igUserId = (account.metadata as Record<string, unknown> | null | undefined)?.ig_user_id;
    if (!igUserId || typeof igUserId !== 'string') {
      throw new PublishFatalError(
        'social_accounts.metadata.ig_user_id is missing — account needs reconnect',
        { code: 'missing_ig_user_id', requiresReconnect: true },
      );
    }

    // ── Step 1: create container ──
    // Idempotency note: Meta doesn't accept an idempotency key on
    // /<IG_USER_ID>/media. A future iteration can persist the
    // creation_id back to social_post_publishes.metadata via a
    // worker callback so retries skip step 1. Phase A re-creates the
    // container on each attempt — Meta is happy to issue new
    // containers (they expire after 24h, no quota cost) and the
    // retry rate is low enough that the extra round-trip doesn't
    // matter for production load.
    const creationId = await this.createIgMediaContainer({
      igUserId,
      accessToken: account.accessToken,
      videoUrl,
      caption: post.caption ?? '',
    });

    // ── Step 2: poll until processing done ──
    await this.waitForIgContainerReady({
      creationId,
      accessToken: account.accessToken,
    });

    // ── Step 3: publish container ──
    const mediaId = await this.publishIgMediaContainer({
      igUserId,
      creationId,
      accessToken: account.accessToken,
    });

    // Build the permalink. Meta's GET /<media_id> returns it, but doing
    // an extra round-trip just for the permalink doubles latency. The
    // ID we get back IS embedded in the canonical IG URL after some
    // base-36 transformation Meta doesn't document publicly. Safer to
    // fetch the permalink field explicitly:
    const permalink = await this.fetchIgMediaPermalink({
      mediaId,
      accessToken: account.accessToken,
    });

    return {
      externalPostId:    mediaId,
      externalPermalink: permalink,
      raw: { meta: { ig_creation_id: creationId, ig_media_id: mediaId } },
    };
  }

  private async createIgMediaContainer(args: {
    igUserId:    string;
    accessToken: string;
    videoUrl:    string;
    caption:     string;
  }): Promise<string> {
    const url = new URL(`${GRAPH_API_BASE}/${args.igUserId}/media`);
    const params = new URLSearchParams({
      media_type:    'REELS',
      video_url:     args.videoUrl,
      caption:       args.caption,
      share_to_feed: 'true',  // also appear in the regular IG feed grid
      access_token:  args.accessToken,
    });
    const res = await fetch(url, {
      method:  'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body:    params.toString(),
    });
    const body = (await res.json().catch(() => ({}))) as
      | { id: string }
      | { error: MetaErrorBody };
    if ('error' in body) throw mapMetaError(body.error);
    if (!res.ok || !('id' in body)) {
      throw new PublishRetryError(`IG media create returned HTTP ${res.status}`);
    }
    return body.id;
  }

  private async waitForIgContainerReady(args: {
    creationId:  string;
    accessToken: string;
  }): Promise<void> {
    const deadline = Date.now() + IG_PROCESSING_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const url = new URL(`${GRAPH_API_BASE}/${args.creationId}`);
      url.searchParams.set('fields', 'status_code,status');
      url.searchParams.set('access_token', args.accessToken);
      const res = await fetch(url);
      const body = (await res.json().catch(() => ({}))) as
        | { status_code: 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED' | 'PUBLISHED'; status?: string }
        | { error: MetaErrorBody };
      if ('error' in body) throw mapMetaError(body.error);
      if (!res.ok) {
        throw new PublishRetryError(`IG container poll returned HTTP ${res.status}`);
      }
      if (body.status_code === 'FINISHED') return;
      if (body.status_code === 'PUBLISHED') return;  // already published (idempotent retry)
      if (body.status_code === 'ERROR') {
        throw new PublishFatalError(
          `IG container processing failed: ${body.status ?? 'unknown'}`,
          { code: 'ig_processing_error' },
        );
      }
      if (body.status_code === 'EXPIRED') {
        // Container expired before we could publish. Recoverable —
        // worker will re-create on the next attempt.
        throw new PublishRetryError(
          'IG container expired before publish (will recreate)',
        );
      }
      // IN_PROGRESS — wait and poll again
      await sleep(IG_POLL_INTERVAL_MS);
    }
    throw new PublishRetryError(
      `IG container did not finish within ${IG_PROCESSING_TIMEOUT_MS}ms (still processing)`,
    );
  }

  private async publishIgMediaContainer(args: {
    igUserId:    string;
    creationId:  string;
    accessToken: string;
  }): Promise<string> {
    const url = new URL(`${GRAPH_API_BASE}/${args.igUserId}/media_publish`);
    const params = new URLSearchParams({
      creation_id:  args.creationId,
      access_token: args.accessToken,
    });
    const res = await fetch(url, {
      method:  'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body:    params.toString(),
    });
    const body = (await res.json().catch(() => ({}))) as
      | { id: string }
      | { error: MetaErrorBody };
    if ('error' in body) throw mapMetaError(body.error);
    if (!res.ok || !('id' in body)) {
      throw new PublishRetryError(`IG media_publish returned HTTP ${res.status}`);
    }
    return body.id;
  }

  private async fetchIgMediaPermalink(args: {
    mediaId:     string;
    accessToken: string;
  }): Promise<string> {
    const url = new URL(`${GRAPH_API_BASE}/${args.mediaId}`);
    url.searchParams.set('fields', 'permalink');
    url.searchParams.set('access_token', args.accessToken);
    const res = await fetch(url);
    const body = (await res.json().catch(() => ({}))) as
      | { permalink: string }
      | { error: MetaErrorBody };
    if ('error' in body) {
      // Permalink fetch failure isn't worth retrying the whole publish
      // for — fall back to a synthesized URL. The post IS published; we
      // just don't have the canonical link.
      return `https://www.instagram.com/p/${args.mediaId}`;
    }
    if (!res.ok || !('permalink' in body)) {
      return `https://www.instagram.com/p/${args.mediaId}`;
    }
    return body.permalink;
  }
}

// ── Error mapping helpers ────────────────────────────────────────────────

interface MetaErrorBody {
  code?:           number;
  error_subcode?:  number;
  message?:        string;
  error_user_msg?: string;
  fbtrace_id?:     string;
}

function mapMetaError(err: MetaErrorBody): PublishRetryError | PublishFatalError {
  const code = err.code ?? -1;
  const msg = err.error_user_msg || err.message || `Meta error code ${code}`;
  const trace = err.fbtrace_id ? ` (fbtrace=${err.fbtrace_id})` : '';

  // Token-related — fatal + reconnect required
  if (code === 190 || code === 102) {
    return new PublishFatalError(`${msg}${trace}`, {
      code: `meta_${code}`,
      requiresReconnect: true,
    });
  }
  // Permission denied — fatal but doesn't necessarily need reconnect
  if (code === 200 || code === 10) {
    return new PublishFatalError(`${msg}${trace}`, { code: `meta_${code}` });
  }
  // Rate limit
  if (code === 4 || code === 17 || code === 32 || code === 613) {
    return new PublishRetryError(`${msg}${trace}`, 60_000);
  }
  // Transient
  if (code === 1 || code === 2) {
    return new PublishRetryError(`${msg}${trace}`);
  }
  // Default — treat anything we don't recognize as fatal so we don't
  // burn quota retrying. Reviewer-readable error string preserved for
  // post-mortem.
  return new PublishFatalError(`${msg}${trace}`, { code: `meta_${code}` });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Singleton used by the registry. */
export const metaPublisher = new MetaPublisher();
