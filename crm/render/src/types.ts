/**
 * Input contract for the SocialPost composition. This is what the
 * render worker hands to Remotion when invoking renderMedia(). Mirrors
 * the data the existing API render route assembles from the social
 * post row + listing row, so the worker's translation step is minimal.
 *
 * Keep this shape STABLE — the worker, the API, and the composition all
 * speak this language. Schema changes here mean changes in all three.
 */

export type AspectRatio = '9:16' | '1:1' | '16:9';
export type Tone = 'energetic' | 'cinematic' | 'luxury';

export interface SocialPostProps {
  /** Ordered list of photo URLs (already filtered to included + reordered). */
  photos: string[];

  /** Pacing preset — drives slot duration + total cycle length. Matches
   *  AnimatedPostPreview TONE_PRESETS. */
  tone: Tone;

  /** Output aspect ratio — drives canvas dims + responsive layout. */
  aspectRatio: AspectRatio;

  /** Text overlays. All optional — composition skips absent fields,
   *  matching the preview's hide_* toggle behavior. */
  overlays: {
    /** Top-left pill — e.g. "JUST LISTED". */
    status?: string;
    /** Hex color for the status pill background. Defaults to brand purple. */
    statusColor?: string;
    /** Big bold address/headline at the bottom — typically the listing
     *  address (resolved from custom_headline OR listing.addr in API). */
    headline?: string;
    /** Smaller line below headline — typically city. */
    subhead?: string;
    /** Stats fields, rendered magazine-style with gold uppercase labels.
     *  Each is independent — composition shows whichever are non-zero. */
    beds?: number;
    baths?: number;
    sqft?: number;
    /** Formatted price string (e.g. "$12.5M" or "Inquire"). */
    price?: string;
  };

  /** Agent end-card data (last "slot" of the carousel). Phase 2 — for
   *  now compositions render photos only without an end card. */
  endCard?: {
    agentName?: string;
    agentPhoto?: string;
    brokerage?: string;
    phone?: string;
  };

  /** Debug: force every photo to use one Ken Burns pattern (0-7).
   *  Set per-render from the composer's "P1…P8" test buttons so the
   *  agent can isolate which pattern looks bad without rebuilding the
   *  worker. When null/undefined the composition falls back to the
   *  RENDER_PATTERN_OVERRIDE env var, then to PATTERN_ORDER rotation. */
  patternOverride?: number | null;
}
