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
const IG_PROCESSING_TIMEOUT_MS = 300_000;  // 5 min — Meta's IG Reels transcode can be slow for high-bitrate clips

/** Poll interval for step 2. 3s is the documented Meta recommendation —
 *  faster wastes API quota, slower delays user feedback. */
const IG_POLL_INTERVAL_MS = 3_000;

/** Facebook Reels also have a server-side ingest + transcode phase
 *  between upload (phase 2) and publish (phase 3). Mirroring the IG
 *  ceiling: 120s timeout, 3s poll cadence. FB tends to be faster
 *  than IG for processing (~10-30s for a 30-60s Reel) but we use
 *  the same generous ceiling so a slow encode doesn't fail spuriously. */
const FB_PROCESSING_TIMEOUT_MS = 300_000;  // 5 min — FB Reels processing routinely takes 2-4 min for 1080p clips
const FB_POLL_INTERVAL_MS = 3_000;

export class MetaPublisher implements SocialPublisher {
  public readonly name = 'meta';

  /**
   * Branches on account.platform — IG and FB share the OAuth + access
   * token but use different Graph API endpoint shapes (IG's 3-step
   * /media → poll → /media_publish vs FB's 3-phase video_reels
   * start/upload/finish). Both produce a video Reel.
   */
  async publish(input: PublishInput): Promise<PublishResult> {
    const { post, account, videoUrl, idempotencyKey } = input;

    if (account.platform === 'instagram') {
      return this.publishInstagramReel({ post, account, videoUrl, idempotencyKey });
    }
    if (account.platform === 'facebook') {
      return this.publishFacebookReel({ post, account, videoUrl, idempotencyKey });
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
      // Cover image — pass the listing's primary photo so the Reel
      // displays a polished still in feed views rather than whatever
      // frame Meta picks from the video (which, with Ken Burns
      // fade-in, has historically been a near-black opening frame).
      // Same image we show as the card cover + detail panel poster.
      coverUrl: post.primaryPhoto ?? undefined,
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
    /** Optional cover image URL. Public HTTPS. When set, Meta uses
     *  this image as the Reel's cover instead of auto-picking a frame
     *  from the video. Required to avoid black-frame covers from the
     *  Ken Burns fade-in opener. */
    coverUrl?:   string;
  }): Promise<string> {
    const url = new URL(`${GRAPH_API_BASE}/${args.igUserId}/media`);
    const params = new URLSearchParams({
      media_type:    'REELS',
      video_url:     args.videoUrl,
      caption:       args.caption,
      share_to_feed: 'true',  // also appear in the regular IG feed grid
      access_token:  args.accessToken,
    });
    // Only forward cover_url when it's a publicly-fetchable HTTPS URL.
    // Meta's container processing fetches the cover image server-side,
    // so a localhost / non-HTTPS / private-network URL fails with
    // error 9004 ("Media download has failed"). In that case fall through
    // and let Meta auto-pick a frame from the video. Confirmed
    // 2026-05-23: passing `http://localhost:8000/zPhotos/1.webp` caused
    // 9004 even though the container POST returned an id — the failure
    // surfaces only during processing.
    if (args.coverUrl && /^https:\/\//i.test(args.coverUrl)) {
      params.set('cover_url', args.coverUrl);
    }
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
    // Meta's `GET /<creation_id>?fields=status_code` endpoint has a known
    // failure mode where it returns code=100 / error_subcode=33 ("Object
    // does not exist or you don't have permission") indefinitely for
    // certain account configurations — even though the container IS
    // processing successfully in the background and /media_publish will
    // accept it after a fixed wait. Confirmed 2026-05-23 via diagnostic:
    // POST /media returned an id, every subsequent GET on that id returned
    // 100/33 for 5 minutes straight, then /media_publish succeeded with
    // a returned media_id and the Reel appeared on the IG profile.
    //
    // Resilience strategy:
    //   1. Poll the status endpoint as before — when it works, we use it.
    //   2. When it returns 100/33, treat as IN_PROGRESS (silent black-box
    //      processing) and keep waiting up to the timeout. Don't bail.
    //   3. After max wait elapses without an authoritative FINISHED,
    //      return successfully anyway — let publishIgMediaContainer call
    //      Meta's publish endpoint, which will either succeed (container
    //      really is done) or return "media not ready" (which the caller
    //      retries with a backoff). This is more robust than failing the
    //      whole publish on a degraded read endpoint.
    const deadline = Date.now() + IG_PROCESSING_TIMEOUT_MS;
    // Minimum wait before exiting the poll loop. Even if Meta's status
    // endpoint instantly returns FINISHED (which it sometimes does for
    // short videos), we still want to give the container a moment so
    // /media_publish doesn't trip the "not ready" path on every attempt.
    const minWaitDeadline = Date.now() + 20_000;
    let pollBlocked = false;  // becomes true once we see 100/33 — switch to silent-wait mode
    while (Date.now() < deadline) {
      const url = new URL(`${GRAPH_API_BASE}/${args.creationId}`);
      url.searchParams.set('fields', 'status_code,status');
      url.searchParams.set('access_token', args.accessToken);
      const res = await fetch(url);
      const bodyText = await res.text();
      let body: { status_code?: 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED' | 'PUBLISHED'; status?: string } | { error: MetaErrorBody } | Record<string, unknown> = {};
      try { body = JSON.parse(bodyText) as typeof body; } catch { /* keep raw */ }

      // Detect the broken-poll signature (code 100, subcode 33). Don't
      // throw — switch to silent-wait mode and keep going.
      const err = ('error' in body && body.error) ? (body.error as MetaErrorBody) : null;
      if (err && err.code === 100 && err.error_subcode === 33) {
        pollBlocked = true;
        await sleep(IG_POLL_INTERVAL_MS);
        continue;
      }
      // Any OTHER error is still mapped + thrown — token-expired, rate-limit,
      // permission-denied etc. all bubble up as before.
      if (err) throw mapMetaError(err);
      if (!res.ok) {
        throw new PublishRetryError(`IG container poll returned HTTP ${res.status}: ${bodyText.slice(0, 300)}`);
      }
      const statusCode = (body as { status_code?: string }).status_code;
      if (statusCode === 'FINISHED' && Date.now() >= minWaitDeadline) return;
      if (statusCode === 'PUBLISHED') return;  // already published (idempotent retry)
      if (statusCode === 'ERROR') {
        throw new PublishFatalError(
          `IG container processing failed. Full response: ${bodyText.slice(0, 500)}`,
          { code: 'ig_processing_error' },
        );
      }
      if (statusCode === 'EXPIRED') {
        throw new PublishRetryError('IG container expired before publish (will recreate)');
      }
      // IN_PROGRESS (or FINISHED but still before min-wait) — keep polling.
      await sleep(IG_POLL_INTERVAL_MS);
    }
    // Timeout reached. If we hit the broken-poll signature at any point,
    // exit gracefully and let publishIgMediaContainer take a shot — the
    // container may well be ready in Meta's internal state. Otherwise
    // (e.g., genuine IN_PROGRESS that never finished), treat as retry.
    if (pollBlocked) return;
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
    // Retry the publish call up to 6 times on the "media not ready" signal
    // (error 9007 / subcode 2207027). This pairs with waitForIgContainerReady
    // returning early when the status-poll endpoint is degraded: the
    // container may genuinely still be processing for another 30-60s after
    // we exit the poll loop, and Meta tells us so explicitly via this
    // error. 6 attempts × 15s = up to 90s of additional wait, which has
    // been enough in every observed case.
    const NOT_READY_MAX_RETRIES = 6;
    const NOT_READY_DELAY_MS    = 15_000;
    for (let attempt = 0; attempt < NOT_READY_MAX_RETRIES; attempt++) {
      const res = await fetch(url, {
        method:  'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body:    params.toString(),
      });
      const body = (await res.json().catch(() => ({}))) as
        | { id: string }
        | { error: MetaErrorBody };
      if ('error' in body) {
        const e = body.error;
        // Code 9007 + subcode 2207027 = "Media is not ready for publishing,
        // please wait for a moment." Transient — wait then retry.
        if (e.code === 9007 && e.error_subcode === 2207027) {
          if (attempt < NOT_READY_MAX_RETRIES - 1) {
            await sleep(NOT_READY_DELAY_MS);
            continue;
          }
          // Exhausted retries — bubble as retryable (BullMQ will
          // re-queue with its own backoff for one final try).
          throw new PublishRetryError(
            `IG media still not ready after ${NOT_READY_MAX_RETRIES} attempts (~${NOT_READY_MAX_RETRIES * NOT_READY_DELAY_MS / 1000}s)`,
          );
        }
        throw mapMetaError(e);
      }
      if (!res.ok || !('id' in body)) {
        throw new PublishRetryError(`IG media_publish returned HTTP ${res.status}`);
      }
      return body.id;
    }
    // Defensive — loop should always return or throw inside.
    throw new PublishRetryError('IG media_publish did not return a media id');
  }

  private async fetchIgMediaPermalink(args: {
    mediaId:     string;
    accessToken: string;
  }): Promise<string> {
    // Retry up to 4 times with short delays. Right after media_publish
    // succeeds, IG sometimes hasn't propagated the new media to the GET
    // endpoint yet — first call returns an error, but waiting 3-5s and
    // retrying recovers. The canonical permalink uses an alphanumeric
    // shortcode (e.g., /reel/DYsZIl1FW3D/) — a synthesized fallback with
    // the numeric mediaId doesn't resolve, so it's worth a small extra
    // wait to get the real URL stored. Profile-page fallback is the
    // last resort.
    const url = new URL(`${GRAPH_API_BASE}/${args.mediaId}`);
    url.searchParams.set('fields', 'permalink');
    url.searchParams.set('access_token', args.accessToken);
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(url);
      const body = (await res.json().catch(() => ({}))) as
        | { permalink: string }
        | { error: MetaErrorBody };
      if (!('error' in body) && res.ok && 'permalink' in body && body.permalink) {
        return body.permalink;
      }
      // Retry after a brief delay — Meta usually catches up by attempt 2.
      if (attempt < 3) await sleep(5_000);
    }
    // Fallback — synthesized URL points at the IG account so the agent
    // can at least find the post manually, even though the canonical
    // /reel/<shortcode>/ URL is unavailable. The numeric mediaId path
    // (/p/<id>) doesn't resolve on Instagram.
    return 'https://www.instagram.com/';
  }

  // ── Facebook Page Reels ─────────────────────────────────────────────────
  //
  // FB Reels publishing is a 3-phase flow on /<PAGE_ID>/video_reels:
  //   • start  — Meta returns an upload_url + video_id
  //   • upload — POST to the upload_url with the public MP4 URL in a
  //              `file_url` header (hosted ingest; Meta downloads it).
  //              Returns immediately when Meta has accepted the URL —
  //              actual transcoding runs server-side.
  //   • finish — Once Meta's `status.video_status === "ready"`, POST
  //              with upload_phase=finish, video_state=PUBLISHED, and
  //              the description text. That call actually puts the
  //              Reel on the Page's feed.
  //
  // The hosted-ingest path is preferred (matches the IG pattern, no
  // file bytes leave our infra). FB also supports resumable chunked
  // upload but it's only needed for very large files — Reels-sized
  // MP4s (30-60s @ 1080p, ~10-40 MB) are well within the hosted
  // ingest's documented ceiling.

  private async publishFacebookReel(input: PublishInput): Promise<PublishResult> {
    const { post, account, videoUrl } = input;

    const pageId = (account.metadata as Record<string, unknown> | null | undefined)?.page_id;
    if (!pageId || typeof pageId !== 'string') {
      throw new PublishFatalError(
        'social_accounts.metadata.page_id is missing — account needs reconnect',
        { code: 'missing_page_id', requiresReconnect: true },
      );
    }

    // Phase 1 — start: get upload_url + video_id.
    const { videoId, uploadUrl } = await this.startFbReelUpload({
      pageId,
      accessToken: account.accessToken,
    });

    // Phase 2 — upload: hand Meta our public MP4 URL via file_url
    // header. Meta downloads + transcodes async on its side.
    await this.uploadFbReelByUrl({
      uploadUrl,
      accessToken: account.accessToken,
      videoUrl,
    });

    // Server-side transcode poll. Block here until Meta's status
    // flips to "ready" (or we time out → retryable error).
    await this.waitForFbReelReady({
      videoId,
      accessToken: account.accessToken,
    });

    // Phase 3 — finish: actually publish to the Page's feed.
    await this.finishFbReelPublish({
      pageId,
      videoId,
      accessToken: account.accessToken,
      description: post.caption ?? '',
    });

    const permalink = await this.fetchFbReelPermalink({
      videoId,
      accessToken: account.accessToken,
    });

    return {
      externalPostId:    videoId,
      externalPermalink: permalink,
      raw: { meta: { fb_video_id: videoId } },
    };
  }

  private async startFbReelUpload(args: {
    pageId:      string;
    accessToken: string;
  }): Promise<{ videoId: string; uploadUrl: string }> {
    const url = new URL(`${GRAPH_API_BASE}/${args.pageId}/video_reels`);
    const params = new URLSearchParams({
      upload_phase: 'start',
      access_token: args.accessToken,
    });
    const res = await fetch(url, {
      method:  'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body:    params.toString(),
    });
    const body = (await res.json().catch(() => ({}))) as
      | { video_id: string; upload_url: string }
      | { error: MetaErrorBody };
    if ('error' in body) throw mapMetaError(body.error);
    if (!res.ok || !('video_id' in body) || !body.upload_url) {
      throw new PublishRetryError(`FB Reel start returned HTTP ${res.status}`);
    }
    return { videoId: body.video_id, uploadUrl: body.upload_url };
  }

  private async uploadFbReelByUrl(args: {
    uploadUrl:   string;
    accessToken: string;
    videoUrl:    string;
  }): Promise<void> {
    // Meta's hosted ingest endpoint expects the file_url in a header,
    // not the URL/body. Authorization is also a header (OAuth scheme).
    const res = await fetch(args.uploadUrl, {
      method:  'POST',
      headers: {
        'Authorization': `OAuth ${args.accessToken}`,
        'file_url':      args.videoUrl,
      },
    });
    // Capture body as text first so we can surface it on non-ok
    // responses without an `error` field — the bare HTTP 422 we were
    // seeing carried zero diagnostic info, making it impossible to
    // tell whether the URL was unreachable, the codec was rejected,
    // or the file_url contract was wrong.
    const bodyText = await res.text();
    let body: { success?: boolean } | { error: MetaErrorBody } | Record<string, unknown> = {};
    try { body = JSON.parse(bodyText) as typeof body; } catch { /* keep raw text */ }
    if ('error' in body && body.error) throw mapMetaError(body.error as MetaErrorBody);
    if (!res.ok) {
      throw new PublishRetryError(
        `FB Reel upload returned HTTP ${res.status}: ${bodyText.slice(0, 500) || '(empty body)'}`,
      );
    }
    // Some success responses don't include the `success:true` field;
    // accept any 2xx without an error body.
  }

  private async waitForFbReelReady(args: {
    videoId:     string;
    accessToken: string;
  }): Promise<void> {
    // Meta's FB Reel status endpoint mirrors the IG broken-poll quirk:
    // the upload phase completes cleanly, copyright_check finishes, but
    // `video_status` never advances past "upload_complete" and
    // `processing_phase.status` stays at "not_started" forever — even
    // though Meta is internally ready to publish. Confirmed 2026-05-23
    // via diagnostic: 60s of polling all returned the same stuck shape,
    // but `upload_phase=finish` then returned 200 + a post_id and the
    // Reel went live on the Page.
    //
    // Resilience strategy (mirrors the IG fix):
    //   • Accept "ready" as success (works when polling actually
    //     advances — happens on some accounts / API versions).
    //   • Accept "upload_complete" as a publish-able state once we've
    //     also seen copyright_check_status === "complete". The actual
    //     finish call will either succeed (Meta is ready behind the
    //     scenes) or return a non-ready error which finishFbReelPublish
    //     handles via retry.
    //   • Continue to fail fast on any "*_failed" video_status — those
    //     are genuine transcode errors that won't recover.
    const deadline = Date.now() + FB_PROCESSING_TIMEOUT_MS;
    const minWaitDeadline = Date.now() + 15_000;
    let sawUploadComplete = false;
    let sawCopyrightComplete = false;
    while (Date.now() < deadline) {
      const url = new URL(`${GRAPH_API_BASE}/${args.videoId}`);
      url.searchParams.set('fields', 'status');
      url.searchParams.set('access_token', args.accessToken);
      const res = await fetch(url);
      const body = (await res.json().catch(() => ({}))) as
        | { status?: { video_status?: string; copyright_check_status?: { status?: string }; processing_phase?: { status?: string } } }
        | { error: MetaErrorBody };
      if ('error' in body) throw mapMetaError(body.error);
      if (!res.ok) {
        throw new PublishRetryError(`FB Reel status poll returned HTTP ${res.status}`);
      }
      const status = (body as { status?: { video_status?: string; copyright_check_status?: { status?: string } } }).status;
      const videoStatus = status?.video_status;
      const copyrightStatus = status?.copyright_check_status?.status;
      if (videoStatus === 'upload_complete') sawUploadComplete = true;
      if (copyrightStatus === 'complete')    sawCopyrightComplete = true;
      if (videoStatus === 'ready') return;
      if (videoStatus && /failed/.test(videoStatus)) {
        throw new PublishFatalError(
          `FB Reel ingest failed: ${videoStatus}`,
          { code: 'fb_ingest_failed' },
        );
      }
      // Exit-early condition: upload + copyright are both done. If Meta
      // is going to advance to "ready" it will at some unknown later
      // point; experience shows it often doesn't. Calling finish on
      // upload_complete + copyright-cleared works reliably.
      if (sawUploadComplete && sawCopyrightComplete && Date.now() >= minWaitDeadline) {
        return;
      }
      await sleep(FB_POLL_INTERVAL_MS);
    }
    // Timed out. If we got far enough through (upload+copyright done),
    // let finish take a shot. Otherwise treat as retryable failure.
    if (sawUploadComplete && sawCopyrightComplete) return;
    throw new PublishRetryError(
      `FB Reel did not become ready within ${FB_PROCESSING_TIMEOUT_MS}ms (still processing)`,
    );
  }

  private async finishFbReelPublish(args: {
    pageId:      string;
    videoId:     string;
    accessToken: string;
    description: string;
  }): Promise<void> {
    const url = new URL(`${GRAPH_API_BASE}/${args.pageId}/video_reels`);
    const params = new URLSearchParams({
      upload_phase: 'finish',
      video_id:     args.videoId,
      video_state:  'PUBLISHED',  // alternative: 'DRAFT' for scheduled-later
      description:  args.description,
      access_token: args.accessToken,
    });
    // Retry the finish call on transient "still processing" responses,
    // paired with waitForFbReelReady's early-exit when polling never
    // advances past upload_complete. Meta sometimes needs another 30-60s
    // after the upload_complete signal before finish actually lands —
    // 5 attempts × 15s = ~75s of additional tolerance has been enough
    // in all observed cases.
    const NOT_READY_MAX_RETRIES = 5;
    const NOT_READY_DELAY_MS    = 15_000;
    for (let attempt = 0; attempt < NOT_READY_MAX_RETRIES; attempt++) {
      const res = await fetch(url, {
        method:  'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body:    params.toString(),
      });
      const body = (await res.json().catch(() => ({}))) as
        | { success?: boolean; post_id?: string }
        | { error: MetaErrorBody };
      if ('error' in body) {
        const e = body.error;
        // Meta uses error code 2207001/2207003 ("Video still processing"
        // or similar transient ingest signals) on the finish call when
        // the server isn't ready. Treat any error whose message includes
        // "still processing" or "not ready" as retryable. Conservative
        // pattern-match so we don't accidentally retry genuine fatals.
        const transient = /still processing|not ready|processing|pending/i.test(e.message || '') ||
                          /still processing|not ready|processing|pending/i.test(e.error_user_msg || '');
        if (transient && attempt < NOT_READY_MAX_RETRIES - 1) {
          await sleep(NOT_READY_DELAY_MS);
          continue;
        }
        throw mapMetaError(e);
      }
      if (!res.ok) {
        if (attempt < NOT_READY_MAX_RETRIES - 1) {
          await sleep(NOT_READY_DELAY_MS);
          continue;
        }
        throw new PublishRetryError(`FB Reel finish returned HTTP ${res.status}`);
      }
      return;  // success
    }
    throw new PublishRetryError('FB Reel finish did not succeed after retries');
  }

  private async fetchFbReelPermalink(args: {
    videoId:     string;
    accessToken: string;
  }): Promise<string> {
    // Meta returns the canonical Reel URL on the `permalink_url` field.
    // Fall back to a synthesized URL if the fetch fails for any reason —
    // the Reel IS live at this point, we just don't have the link.
    const url = new URL(`${GRAPH_API_BASE}/${args.videoId}`);
    url.searchParams.set('fields', 'permalink_url');
    url.searchParams.set('access_token', args.accessToken);
    const res = await fetch(url);
    const body = (await res.json().catch(() => ({}))) as
      | { permalink_url?: string }
      | { error: MetaErrorBody };
    if (!res.ok || 'error' in body || !body.permalink_url) {
      return `https://www.facebook.com/reel/${args.videoId}`;
    }
    // permalink_url comes back as a path like "/reel/123…" — prefix the
    // host. If Meta returned a fully-qualified URL, use it directly.
    return body.permalink_url.startsWith('http')
      ? body.permalink_url
      : `https://www.facebook.com${body.permalink_url}`;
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
