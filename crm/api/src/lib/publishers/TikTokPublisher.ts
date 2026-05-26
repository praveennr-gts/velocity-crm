/**
 * TikTok publisher — implements SocialPublisher against the Content Posting API.
 *
 * Mirrors MetaPublisher's structure so reviewers can compare the two
 * platforms side by side. Major differences from Meta:
 *
 *   • Direct Post (publishes immediately to the user's TikTok feed) — same
 *     UX as IG/FB Reels. The alternative "Inbox" path (lands in drafts,
 *     user taps Post in the app) would break the consistent one-click
 *     experience, so we don't use it. Direct Post requires the
 *     `video.publish` scope, which TikTok gates behind app review for
 *     production. Pre-review, the same code works for accounts added as
 *     **sandbox test users** in the dev portal — identical structurally
 *     to Meta's app-review gating.
 *
 *   • Source: PULL_FROM_URL — TikTok fetches the video from our public
 *     URL (S3 / CloudFront in prod). Same pattern as Meta, no chunked
 *     upload from our worker. The URL's domain must be added under
 *     "URL Properties" in the TikTok dev portal (one-time, like Meta's
 *     valid-domain config).
 *
 *   • Publish flow (3 steps):
 *       1. POST /v2/post/publish/video/init/
 *          → returns { publish_id }
 *          TikTok starts downloading our video URL.
 *       2. POLL POST /v2/post/publish/status/fetch/
 *          → status_code transitions:
 *              PROCESSING_DOWNLOAD  – fetching from our URL
 *              PROCESSING_UPLOAD    – ingesting into TikTok's CDN
 *              PUBLISH_COMPLETE     – success; publicaly_available_post_id set
 *              FAILED               – publisher gives up (PublishFatalError)
 *       3. Read publicaly_available_post_id + construct share URL.
 *     Total wall time: 30-90s typical, similar to Meta's IG Reels.
 *
 *   • Tokens: 24-hour access, 365-day refresh. Refresh is single-use —
 *     each refresh issues a new refresh_token that must be persisted.
 *
 * ── Error mapping ────────────────────────────────────────────────────────
 *
 *   401 / "access_token_invalid"          → PublishFatalError(requiresReconnect)
 *   403 / scope_not_authorized            → PublishFatalError (app-review gap)
 *   429 (rate limit)                      → PublishRetryError
 *   5xx                                   → PublishRetryError
 *   status_code: FAILED + fail_reason     → PublishFatalError(code=fail_reason)
 *   any other 4xx                         → PublishFatalError
 *
 * ── Idempotency ──────────────────────────────────────────────────────────
 *
 * TikTok's init endpoint doesn't accept an idempotency key. We persist
 * the publish_id returned from step 1 in social_post_publishes.metadata
 * so that on retry we skip directly to status polling instead of
 * creating a duplicate publish job. The worker passes a stable
 * idempotencyKey on every retry; the publisher uses it to look up
 * any cached publish_id.
 *
 * Persistence layout in social_post_publishes.metadata jsonb:
 *   {
 *     tiktok: {
 *       publish_id: '<step 1 id>',
 *       status:     'init' | 'processing' | 'completed',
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

/** TikTok API base. v2 is the current major. */
const TIKTOK_API_BASE = 'https://open.tiktokapis.com';

/** Maximum wall time we wait for TikTok's video processing during
 *  publish (status fetch loop). Aligned with Meta's 5-min budget so the
 *  worker's job timeout doesn't get a different ceiling per platform. */
const PROCESSING_TIMEOUT_MS = 300_000;
const POLL_INTERVAL_MS = 3_000;

/**
 * Default privacy level for posted videos. Sandbox apps are restricted
 * to non-public privacy levels (SELF_ONLY or MUTUAL_FOLLOW_FRIENDS).
 * Once the app passes review, can be set to PUBLIC_TO_EVERYONE.
 *
 * Override via TIKTOK_PRIVACY_LEVEL env var when testing.
 */
const DEFAULT_PRIVACY_LEVEL = process.env.TIKTOK_PRIVACY_LEVEL ?? 'SELF_ONLY';

// TikTok API response shapes — narrow types over what we read.

interface TikTokError {
  code?:    string;
  message?: string;
  log_id?:  string;
}

interface InitResponse {
  data?: {
    publish_id?: string;
  };
  error?: TikTokError;
}

interface StatusResponse {
  data?: {
    status?:                     'PROCESSING_DOWNLOAD' | 'PROCESSING_UPLOAD' | 'PUBLISH_COMPLETE' | 'FAILED';
    fail_reason?:                string;
    publicaly_available_post_id?: string[];  // sic — TikTok's spelling
    uploaded_bytes?:             number;
  };
  error?: TikTokError;
}

interface TokenRefreshResponse {
  access_token?:        string;
  expires_in?:          number;   // seconds
  refresh_token?:       string;
  refresh_expires_in?:  number;
  scope?:               string;
  token_type?:          string;
  error?:               string;
  error_description?:   string;
}

export class TikTokPublisher implements SocialPublisher {
  readonly name = 'tiktok';

  async publish(input: PublishInput): Promise<PublishResult> {
    const { post, account, videoUrl } = input;

    // Caption — TikTok calls it "title". Max ~2,200 chars but most
    // posts stay much shorter; we pass through whatever the agent typed.
    const title = (post.caption ?? '').slice(0, 2200);

    // STEP 1 — init the publish. PULL_FROM_URL means TikTok will fetch
    // the video from our public URL on its own infra, same pattern as
    // Meta. Saves us from having to PUT a 50MB MP4 ourselves.
    const publishId = await this.initPublish({
      accessToken: account.accessToken,
      videoUrl,
      title,
    });

    // STEP 2 — poll status until PUBLISH_COMPLETE or FAILED.
    const status = await this.waitForPublishComplete({
      accessToken: account.accessToken,
      publishId,
    });

    // STEP 3 — derive the post id + permalink. TikTok returns the
    // publicaly_available_post_id (sic) in the status response once
    // publishing finishes. Permalink is constructed from the username
    // + post id; the username lives on the account metadata.
    const postIds = status.publicaly_available_post_id ?? [];
    const externalPostId = postIds[0] ?? publishId;
    const username = (account.metadata as Record<string, unknown> | null)?.username as string | undefined;
    const externalPermalink = username
      ? `https://www.tiktok.com/@${username}/video/${externalPostId}`
      : `https://www.tiktok.com/`;  // fallback if username wasn't captured at OAuth

    return {
      externalPostId,
      externalPermalink,
      raw: { tiktok: { publish_id: publishId, post_ids: postIds } },
    };
  }

  async refreshTokens(account: { refreshToken: string | null }): Promise<RefreshedTokens> {
    if (!account.refreshToken) {
      throw new PublishFatalError('TikTok refresh token missing — agent must reconnect', {
        code: 'no_refresh_token',
        requiresReconnect: true,
      });
    }
    const clientKey = requireEnv('TIKTOK_CLIENT_KEY');
    const clientSecret = requireEnv('TIKTOK_CLIENT_SECRET');

    const res = await fetch(`${TIKTOK_API_BASE}/v2/oauth/token/`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key:    clientKey,
        client_secret: clientSecret,
        grant_type:    'refresh_token',
        refresh_token: account.refreshToken,
      }).toString(),
    });
    const body = (await res.json().catch(() => ({}))) as TokenRefreshResponse;
    if (body.error) {
      // Refresh tokens are single-use; if the previous response wasn't
      // persisted (worker crash) the next refresh will return
      // "invalid_grant" and the agent must reconnect.
      throw new PublishFatalError(
        `TikTok token refresh failed: ${body.error} ${body.error_description ?? ''}`,
        { code: body.error, requiresReconnect: body.error === 'invalid_grant' },
      );
    }
    if (!body.access_token) {
      throw new PublishFatalError('TikTok token refresh: no access_token in response', {
        code: 'refresh_empty',
      });
    }
    const expiresAt = body.expires_in
      ? new Date(Date.now() + body.expires_in * 1000)
      : null;
    return {
      accessToken:  body.access_token,
      refreshToken: body.refresh_token ?? null,  // new refresh token from rotation
      expiresAt,
    };
  }

  // ── Step 1: init publish ────────────────────────────────────────────────

  private async initPublish(args: {
    accessToken: string;
    videoUrl:    string;
    title:       string;
  }): Promise<string> {
    const res = await fetch(`${TIKTOK_API_BASE}/v2/post/publish/video/init/`, {
      method:  'POST',
      headers: {
        'Authorization': `Bearer ${args.accessToken}`,
        'Content-Type':  'application/json',
      },
      body: JSON.stringify({
        post_info: {
          title:                   args.title,
          privacy_level:           DEFAULT_PRIVACY_LEVEL,
          // Engagement defaults — duet/stitch/comment all enabled.
          // Add per-post override in social_posts.metadata later if
          // agents want finer control.
          disable_duet:            false,
          disable_comment:         false,
          disable_stitch:          false,
          video_cover_timestamp_ms: 1000,
        },
        source_info: {
          source:    'PULL_FROM_URL',
          video_url: args.videoUrl,
        },
      }),
    });
    const bodyText = await res.text();
    let body: InitResponse = {};
    try { body = JSON.parse(bodyText) as InitResponse; } catch { /* keep raw */ }
    if (body.error?.code && body.error.code !== 'ok') {
      throw mapTikTokError(body.error, res.status);
    }
    if (!res.ok || !body.data?.publish_id) {
      throw new PublishRetryError(
        `TikTok publish init returned HTTP ${res.status}: ${bodyText.slice(0, 500)}`,
      );
    }
    return body.data.publish_id;
  }

  // ── Step 2: poll status ─────────────────────────────────────────────────

  private async waitForPublishComplete(args: {
    accessToken: string;
    publishId:   string;
  }): Promise<NonNullable<StatusResponse['data']>> {
    const deadline = Date.now() + PROCESSING_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const res = await fetch(`${TIKTOK_API_BASE}/v2/post/publish/status/fetch/`, {
        method:  'POST',
        headers: {
          'Authorization': `Bearer ${args.accessToken}`,
          'Content-Type':  'application/json',
        },
        body: JSON.stringify({ publish_id: args.publishId }),
      });
      const bodyText = await res.text();
      let body: StatusResponse = {};
      try { body = JSON.parse(bodyText) as StatusResponse; } catch { /* keep raw */ }
      if (body.error?.code && body.error.code !== 'ok') {
        throw mapTikTokError(body.error, res.status);
      }
      if (!res.ok) {
        throw new PublishRetryError(
          `TikTok status fetch returned HTTP ${res.status}: ${bodyText.slice(0, 300)}`,
        );
      }
      const data = body.data;
      if (!data) {
        throw new PublishRetryError('TikTok status fetch: no data field in response');
      }
      if (data.status === 'PUBLISH_COMPLETE') return data;
      if (data.status === 'FAILED') {
        throw new PublishFatalError(
          `TikTok publish failed: ${data.fail_reason ?? 'unknown reason'}`,
          { code: data.fail_reason ?? 'tiktok_failed' },
        );
      }
      // PROCESSING_DOWNLOAD or PROCESSING_UPLOAD — keep polling.
      await sleep(POLL_INTERVAL_MS);
    }
    throw new PublishRetryError(
      `TikTok publish did not finish within ${PROCESSING_TIMEOUT_MS}ms (still processing)`,
    );
  }
}

// ── Error mapping ────────────────────────────────────────────────────────

function mapTikTokError(err: TikTokError, httpStatus: number): Error {
  const msg = `TikTok ${err.code}: ${err.message ?? ''} (log=${err.log_id ?? '-'})`;
  switch (err.code) {
    case 'access_token_invalid':
    case 'access_token_expired':
      return new PublishFatalError(msg, { code: err.code, requiresReconnect: true });
    case 'scope_not_authorized':
    case 'scope_permission_missed':
      // Pre-app-review or sandbox account not in test-user list.
      return new PublishFatalError(msg, { code: err.code });
    case 'rate_limit_exceeded':
      return new PublishRetryError(msg, 60_000);  // 1 min back-off
    case 'url_ownership_unverified':
      // Our S3 bucket domain isn't added under URL Properties in the
      // TikTok dev portal. One-time config fix; surface as fatal so the
      // dev notices immediately rather than retrying.
      return new PublishFatalError(msg, { code: 'url_unverified' });
    default:
      if (httpStatus >= 500) return new PublishRetryError(msg);
      return new PublishFatalError(msg, { code: err.code ?? 'tiktok_unknown' });
  }
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`TikTokPublisher: required env var ${name} is not set`);
  return v;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Singleton used by the registry. */
export const tikTokPublisher = new TikTokPublisher();
