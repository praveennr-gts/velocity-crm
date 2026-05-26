/**
 * Publisher registry — maps a platform string to its concrete
 * SocialPublisher implementation.
 *
 * The publish worker uses this to resolve "which publisher do I need
 * for this publish row's platform?" without knowing about specific
 * implementations.
 *
 * ── Dev fallback ─────────────────────────────────────────────────────────
 *
 * When the env vars required for a real publisher aren't set
 * (e.g., META_APP_ID is empty in a fresh dev clone), the registry
 * substitutes the MockPublisher with a loud warning. This keeps the
 * dev experience "things work, just don't actually post" rather than
 * "the API crashes on publish."
 *
 * Production refuses to use the mock — NODE_ENV='production' + missing
 * credentials throws on registry construction, surfacing the misconfig
 * loud and early instead of silently no-op-ing publishes.
 *
 * ── Adding a platform ────────────────────────────────────────────────────
 *
 * 1. Implement SocialPublisher in lib/publishers/<Platform>Publisher.ts
 * 2. Add the platform key + import here
 * 3. Add credential env vars to the prod-required check below if applicable
 *
 * Existing code (routes, worker, queue, frontend) doesn't change.
 */

import type { SocialPublisher } from './SocialPublisher.js';
import { metaPublisher } from './MetaPublisher.js';
import { tikTokPublisher } from './TikTokPublisher.js';
import { mockPublisher } from './MockPublisher.js';

/** Platform identifiers — match social_post_publishes.platform CHECK. */
export type SupportedPlatform = 'instagram' | 'facebook' | 'tiktok' | 'youtube';

/**
 * Resolve a publisher for a given platform.
 *
 * Returns the real publisher if credentials are configured, the mock
 * if running in dev without credentials, or throws in production
 * when credentials are missing.
 */
export function publisherFor(platform: SupportedPlatform): SocialPublisher {
  // Meta family — Instagram + Facebook share the publisher + creds.
  if (platform === 'instagram' || platform === 'facebook') {
    if (process.env.META_APP_ID && process.env.META_APP_SECRET) {
      return metaPublisher;
    }
    return requireMockOrFail('meta', 'META_APP_ID + META_APP_SECRET');
  }

  // TikTok — Direct Post via Content Posting API.
  if (platform === 'tiktok') {
    if (process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET) {
      return tikTokPublisher;
    }
    return requireMockOrFail('tiktok', 'TIKTOK_CLIENT_KEY + TIKTOK_CLIENT_SECRET');
  }

  // YouTube — not yet implemented. Mock in dev, fatal in prod.
  if (platform === 'youtube') {
    return requireMockOrFail('youtube', 'YOUTUBE_* credentials');
  }

  // TypeScript guarantees we've covered the union, but defend against
  // a future platform string sneaking through (e.g., from a stale DB row).
  const exhaustive: never = platform;
  throw new Error(`No publisher registered for platform: ${String(exhaustive)}`);
}

/**
 * Helper for the missing-credentials branches: in dev, return the
 * mock with a console warning; in prod, throw so deploys fail loud.
 */
function requireMockOrFail(platformName: string, missingVars: string): SocialPublisher {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      `Production deploy is missing required env vars for ${platformName} publisher: ` +
      `${missingVars}. Refusing to fall back to MockPublisher in production.`,
    );
  }
  // eslint-disable-next-line no-console
  console.warn(
    `[publishers/registry] ${missingVars} not set — using MockPublisher for ` +
    `${platformName}. Posts will appear in logs only; nothing reaches the platform. ` +
    `Set the env vars + restart to enable real publishing.`,
  );
  return mockPublisher;
}

/**
 * Inspection helper used by:
 *   • routes/social-posts.ts /publish — gates the bulk publish
 *   • workers/scheduled-publish-sweeper.ts — gates auto-fire
 *
 * "Live" here means: a publish job for this platform won't blow up at
 * worker time. That's a superset of "real publisher wired" — it
 * includes the dev-mode mock fallback, since publisherFor() returns
 * the mock cleanly when credentials are missing in dev. Keeping the
 * two helpers' semantics aligned avoids the bug where /publish gates
 * a request that the worker would have handled fine via the mock.
 *
 * Production behavior is unchanged: with NODE_ENV='production' and no
 * credentials, publisherFor() throws, so this returns false to stop
 * the upstream gate from enqueueing a job that would fatally fail.
 */
export function isPlatformLive(platform: SupportedPlatform): boolean {
  if (platform === 'instagram' || platform === 'facebook') {
    if (process.env.META_APP_ID && process.env.META_APP_SECRET) return true;
    // Dev fallback — mock publisher will handle it (see publisherFor).
    return process.env.NODE_ENV !== 'production';
  }
  if (platform === 'tiktok') {
    if (process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET) return true;
    return process.env.NODE_ENV !== 'production';
  }
  // Other platforms have no real publisher yet — mock-only path. Same
  // dev fallback semantics.
  return process.env.NODE_ENV !== 'production';
}
