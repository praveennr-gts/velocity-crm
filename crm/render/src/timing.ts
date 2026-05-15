/**
 * Timing + layout constants — these MUST match the preview's TONE_PRESETS
 * and animation timing exactly, because that's the whole point of the
 * Remotion migration: preview-to-render parity.
 *
 * Source of truth in the frontend: crm/js/social-marketing.jsx, look for
 * the comment block beginning "// ── Animation choreography ──" inside
 * AnimatedPostPreview. If you change these numbers, change them BOTH
 * places or the rendered MP4 will drift from what the agent saw.
 */

import type { Tone, AspectRatio } from './types';

/** Per-photo slot duration in milliseconds. Matches frontend TONE_PRESETS
 *  in social-marketing.jsx — when you change values here, change them
 *  BOTH places or preview will drift from render.
 *
 *  UI labels these values as "Fast / Medium / Slow" (the schema column
 *  stays `tone` to avoid a DB migration, but agents see Speed in the UI).
 *
 *  Even 1.5s step between tiers chosen so the speed difference is
 *  perceptible at a glance:
 *    Fast    6.0s slot   → 8 photos × 6.0 - 7 × 1.2 overlap = 39.6s
 *    Medium  7.5s slot   → 8 photos × 7.5 - 7 × 1.5 overlap = 49.5s
 *    Slow    9.0s slot   → 8 photos × 9.0 - 7 × 1.8 overlap = 59.4s
 *
 *  All three sit under the 60s YouTube Shorts cap at the max 8-photo
 *  case, so a Slow / 8-photo render still qualifies as a Short. Reels
 *  and TikTok have looser caps (90s / 10min) so they're never at risk. */
export const SLOT_MS_BY_TONE: Record<Tone, number> = {
  energetic: 6000,  // user-facing label: "Fast"
  cinematic: 7500,  // user-facing label: "Medium"
  luxury:    9000,  // user-facing label: "Slow"
};

/** Crossfade between adjacent photos as a fraction of the slot. 20% means
 *  the next photo begins fading in when the current is 80% done — gives
 *  ~1s of overlap at cinematic pace. Matches preview's vp-opacity keyframe. */
export const CROSSFADE_RATIO = 0.20;

/** Frame rate for output. Configurable via the RENDER_FPS env var
 *  on the worker container; defaults to 60.
 *
 *  Trade-offs by value:
 *    • 30 — fastest renders (~15-20s on production hardware,
 *      ~50s on dev). Motion is acceptable for most viewers but
 *      noticeably less smooth than the preview during continuous
 *      pan/zoom (the preview animates at the browser's 60Hz
 *      refresh rate, so 30fps MP4 sees half as many distinct
 *      positions per second).
 *    • 60 — smooth motion that matches the preview (~30-40s
 *      production, ~90s dev). Instagram Reels, TikTok, and FB
 *      Reels all support and play back 60fps natively.
 *    • Other values (24, 45, 48) work technically but are
 *      NON-STANDARD for short-form social — some platforms will
 *      transcode them down to 30/60, wasting our render quality.
 *      Stick with 30 or 60 unless you have a specific reason.
 *
 *  Setting RENDER_FPS=30 in production saves about 50% on render
 *  time + storage. Setting RENDER_FPS=60 is the visual-fidelity
 *  default. The flag is per-worker so you can A/B test by spinning
 *  up two pools with different fps and routing percentage of traffic. */
const _parsed = parseInt(process.env.RENDER_FPS ?? '60', 10);
export const FPS = Number.isFinite(_parsed) && _parsed >= 24 && _parsed <= 60 ? _parsed : 60;

/** Canvas dimensions per aspect ratio. 1080p on the short side keeps us in
 *  Instagram/TikTok's accepted upload quality without bloating files. */
export const DIMENSIONS: Record<AspectRatio, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '1:1':  { width: 1080, height: 1080 },
  '16:9': { width: 1920, height: 1080 },
};

/**
 * Total carousel duration in seconds. Photos × slot duration, minus
 * crossfade overlap between adjacent photos (otherwise we'd render extra
 * empty time per crossfade).
 *
 * Example: 8 photos × 6s slot, 20% crossfade = 8*6 - 7*1.2 = 39.6s.
 */
export function totalDurationSec(photoCount: number, tone: Tone): number {
  const slot = SLOT_MS_BY_TONE[tone] / 1000;
  const overlap = slot * CROSSFADE_RATIO;
  return photoCount * slot - Math.max(0, photoCount - 1) * overlap;
}

/**
 * Animation choreography — per-element entrance timing in SECONDS from
 * the start of the video. Mirrors AnimatedPostPreview's keyframe schedule.
 * Each piece slides/fades in at its own start time; all fade out together
 * at exitAt() seconds.
 *
 * The cascade gap (~0.4s between elements) was chosen because shorter
 * gaps make the entries feel simultaneous, longer gaps drag.
 */
export const OVERLAY_ENTRANCE_SEC = {
  status:  0.2,
  address: 0.6,
  stats:   1.0,
  price:   1.4,
};

/** When overlays fade out — 1s before video end, matching preview's
 *  84% fadeout window for an end-card transition. */
export function exitAtSec(totalSec: number): number {
  return Math.max(totalSec - 1, totalSec * 0.5);
}

/** Duration of each entry animation (in seconds). The preview uses CSS
 *  durations in the 250-400ms range; we mirror that for the slides
 *  and use a slightly longer fade for the address. */
export const ENTRANCE_DURATION_SEC = {
  status:  0.5,
  address: 0.4,
  stats:   0.5,
  price:   0.5,
};

/** Duration of the synchronized fade-out at the end. */
export const EXIT_FADE_SEC = 0.8;
