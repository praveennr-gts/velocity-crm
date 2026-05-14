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

/** Per-photo slot duration in milliseconds. Matches frontend SLOT_MS_BY_TONE
 *  (TONE_PRESETS in social-marketing.jsx) — when you change values here,
 *  change them BOTH places or preview will drift from render.
 *
 *  Slowed ~10% from original (4.5/6.0/7.5s) → (5.0/6.6/8.0s) to address
 *  visible choppiness on the diagonal+zoom patterns (P5/P6) at 30fps.
 *  Per-frame pixel displacement drops proportionally with slot duration,
 *  so the eye sees less "stepping" between frames during fast motion.
 *
 *  Trade-off: total video length increases ~10% per tone. Fast still
 *  fits comfortably under Instagram Reels' 60s sweet spot:
 *    Fast    5.0s × 9 slots = 45.0s
 *    Medium  6.6s × 9 slots = 59.4s (right at the edge)
 *    Slow    8.0s × 9 slots = 72.0s (over Reels sweet spot, fine for
 *                                    longer-form Premium tier) */
export const SLOT_MS_BY_TONE: Record<Tone, number> = {
  energetic: 5000,
  cinematic: 6600,
  luxury:    8000,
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
