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
import { mockPublisher } from './MockPublisher.js';

/** Platform identifiers — match social_post_publishes.platform CHECK. */
export type SupportedPlatform = 'instagram' | 'facebook' | 'tiktok' | 'linkedin' | 'youtube';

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

  // Platforms not yet implemented — mock in dev, fatal in production.
  // Reviewer-friendly: keeps the registry exhaustive over the type union.
  if (platform === 'linkedin' || platform === 'tiktok' || platform === 'youtube') {
    return requireMockOrFail(platform, `${platform.toUpperCase()}_* credentials`);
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
 * Inspection helper for the /accounts UI: which platforms have a
 * real publisher wired up right now? Used to indicate "this platform
 * isn't connectable yet" in the UI before the agent tries the OAuth.
 */
export function isPlatformLive(platform: SupportedPlatform): boolean {
  if (platform === 'instagram' || platform === 'facebook') {
    return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
  }
  // Others not yet implemented.
  return false;
}
