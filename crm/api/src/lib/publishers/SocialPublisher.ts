/**
 * Social media publisher — strategy interface.
 *
 * One `SocialPublisher` implementation per external platform (Meta,
 * LinkedIn, TikTok, etc.). The publish worker resolves which publisher
 * to use based on the publish row's `platform` column, then calls
 * `publish()` with everything needed to post the video.
 *
 * Design notes for reviewers:
 *
 *   • The interface is intentionally small (one required method) so
 *     adding a platform is a one-file change. Optional methods exist
 *     for platform-specific lifecycle (token refresh) but have
 *     sensible defaults the worker uses when omitted.
 *
 *   • Errors are typed (PublishRetryError / PublishFatalError) so the
 *     worker can make a routing decision (retry vs give up) without
 *     parsing error strings. Implementations MUST throw one of the
 *     two — anything else bubbles as an unhandled error and the worker
 *     treats it as fatal with high alert priority.
 *
 *   • Publishers MUST be idempotent under retry. The worker passes an
 *     `idempotencyKey` that the publisher should use to dedupe with
 *     the platform (when supported) or to short-circuit when the
 *     publish row already has an `external_post_id`.
 *
 *   • Publishers receive DECRYPTED tokens — the worker handles the
 *     encrypt/decrypt boundary. Publisher code never reads from the
 *     DB or talks to oauth-tokens.ts directly.
 *
 *   • Publishers should NOT log token values. Structured logging in
 *     the worker redacts on the way out; publishers should pass only
 *     IDs / status codes / counts to their log calls.
 */

import type { SocialAccount, SocialPost } from '../../db/schema.js';

/**
 * Decrypted account record — the encrypted access_token and
 * refresh_token columns have already been run through oauth-tokens.ts.
 * Other fields are passed through unchanged.
 */
export type DecryptedSocialAccount = Omit<SocialAccount, 'accessToken' | 'refreshToken'> & {
  accessToken: string;
  refreshToken: string | null;
};

/**
 * Everything a publisher needs to post a video.
 *
 * post           — the social_posts row. Caption, scheduled_at, etc.
 * account        — decrypted social_accounts row for the target platform.
 * videoUrl       — public URL of the rendered MP4. The platform's
 *                  servers fetch from here, so it must be reachable
 *                  from the public internet (not localhost). The worker
 *                  resolves this from post.renderedVideoUrl with any
 *                  necessary host-rewriting (ngrok in dev, R2 in prod).
 * idempotencyKey — caller-stable identifier. The worker passes
 *                  `${post.id}:${platform}:${account.id}`. Publishers
 *                  should use it to dedupe with the platform when
 *                  the platform supports idempotency keys, or to
 *                  short-circuit local re-attempts of an already-
 *                  succeeded post.
 */
export interface PublishInput {
  post:           SocialPost;
  account:        DecryptedSocialAccount;
  videoUrl:       string;
  idempotencyKey: string;
}

/**
 * Result of a successful publish.
 *
 * externalPostId    — the platform's stable id for the published post.
 *                     Stored on the publish row for deep-linking and
 *                     future analytics polling.
 * externalPermalink — public URL agents can open in a browser to see
 *                     the post. Format varies per platform; sometimes
 *                     not returned by the platform's API and must be
 *                     constructed (e.g., "https://instagram.com/p/<id>").
 * raw               — opaque platform-specific data the publisher wants
 *                     to persist for debugging. Stored on the publish
 *                     row's metadata column. Optional.
 */
export interface PublishResult {
  externalPostId:    string;
  externalPermalink: string;
  raw?:              Record<string, unknown>;
}

/**
 * Token refresh result. Returned by optional refreshTokens() method.
 *
 * The worker takes this back, re-encrypts the new tokens, and writes
 * them to the social_accounts row before retrying the publish call.
 */
export interface RefreshedTokens {
  accessToken:    string;
  refreshToken?:  string | null;
  expiresAt?:     Date | null;
}

/**
 * The strategy interface every publisher implements.
 */
export interface SocialPublisher {
  /** Human-readable name for logs / errors. e.g., 'meta', 'linkedin'. */
  readonly name: string;

  /**
   * Post the video. Must throw PublishRetryError or PublishFatalError
   * on failure — those are the only signals the worker understands.
   *
   * Implementations should:
   *   1. Check whether `input.post.metadata` already has an external id
   *      for this platform — if yes, return that without re-posting
   *      (idempotency under retry).
   *   2. Validate the video URL is reachable (HEAD or trust the caller).
   *   3. Call the platform's API. Map known error codes to retry vs fatal:
   *      - 5xx → retry
   *      - Rate limit (429) → retry with backoff hint
   *      - Auth (401, expired token) → call refreshTokens or fatal
   *      - Permission (403) → fatal
   *      - Validation (400, bad video format) → fatal
   *   4. On success, return the platform's id + permalink.
   */
  publish(input: PublishInput): Promise<PublishResult>;

  /**
   * OPTIONAL — refresh expired/expiring tokens. Called by the worker
   * before publish() when the row's `token_expires_at` is within a
   * 60-second buffer of now (so we don't race expiry mid-publish).
   *
   * Implementations that don't have a refresh flow (e.g., Instagram
   * Basic Display, which issues 60-day long-lived tokens that must be
   * manually renewed) can omit this method. The worker treats the
   * absence as "tokens don't auto-refresh" and surfaces a
   * "reconnect required" UI to the agent when the token has expired.
   */
  refreshTokens?(account: DecryptedSocialAccount): Promise<RefreshedTokens>;
}

// ── Error types ──────────────────────────────────────────────────────────
// Two flavours of failure: retryable (worker schedules a retry) and
// fatal (worker marks the publish row failed and stops). Concrete
// platform errors map to one of these on their way out of the publisher.

/**
 * Transient failure — worker will retry with exponential backoff up to
 * the queue's configured max attempts.
 *
 * Typical causes:
 *   - 5xx from the platform
 *   - Network timeout
 *   - 429 rate limit (carry the retry-after hint if the platform sent one)
 */
export class PublishRetryError extends Error {
  public readonly retryAfterMs?: number;

  constructor(message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'PublishRetryError';
    this.retryAfterMs = retryAfterMs;
  }
}

/**
 * Terminal failure — worker marks the publish row failed and does NOT
 * retry. Agent has to take action (reconnect account, change post
 * content, etc.) and trigger a new publish.
 *
 * Typical causes:
 *   - 401 with no refresh token / refresh also failed → "reconnect needed"
 *   - 403 permission denied
 *   - 400 validation (e.g., video duration too long for the platform)
 *   - Platform policy rejection (e.g., copyrighted audio detected)
 */
export class PublishFatalError extends Error {
  /** Platform-specific error code, propagated to the UI for tooltip. */
  public readonly code?: string;
  /** Whether the agent needs to reconnect the account (versus just
   *  edit the post and retry). Drives the UI's call-to-action. */
  public readonly requiresReconnect: boolean;

  constructor(
    message: string,
    options: { code?: string; requiresReconnect?: boolean } = {},
  ) {
    super(message);
    this.name = 'PublishFatalError';
    this.code = options.code;
    this.requiresReconnect = options.requiresReconnect ?? false;
  }
}
