/**
 * SocialPost — the top-level Remotion composition that becomes the MP4.
 *
 * Mirrors AnimatedPostPreview (crm/js/social-marketing.jsx). The agent's
 * preview and the rendered video are produced from the same JSX shape;
 * any visual or animation change must land in BOTH files or the preview
 * will diverge from the output.
 *
 * Render model:
 *   • Remotion drives `useCurrentFrame()` to give us "what frame are we
 *     rendering right now?" We translate that into seconds via the fps
 *     and decide what to show.
 *   • Each photo is drawn as a layer with an opacity envelope (fade in,
 *     hold, fade out) AND a Ken Burns transform (scale + translate
 *     drifting across the slot).
 *   • Overlays (status pill, address, stats, price) sit on top and
 *     cascade in at their entrance times, hold, then fade out together.
 *   • A black gradient sits between overlays and photos for readability.
 *
 * Why interpolate() instead of CSS animations:
 *   • CSS animations don't deterministically render frame-by-frame in
 *     headless Chrome — they advance based on wall-clock time, not the
 *     frame number Remotion is asking for. Using interpolate() with the
 *     frame as input makes every frame deterministic regardless of how
 *     fast the renderer actually runs.
 */

import React from 'react';
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Easing,
} from 'remotion';
import type { SocialPostProps } from './types';
import {
  SLOT_MS_BY_TONE,
  CROSSFADE_RATIO,
  OVERLAY_ENTRANCE_SEC,
  exitAtSec,
  ENTRANCE_DURATION_SEC,
  EXIT_FADE_SEC,
} from './timing';

// ── Ken Burns motion patterns ──
// PORTED 1:1 from AnimatedPostPreview's PATTERNS array in
// crm/js/social-marketing.jsx (look for "const PATTERNS=[" around
// line 996). Every field maps to its CSS counterpart so the render
// uses the EXACT same motion the agent saw in the preview:
//   sf / st  → transform: scale at start / end of slot
//   bp0 / bp1 → background-position at start / end (X%, Y%)
//   ox / oy  → transform-origin (zoom anchor in frame)
//   bgSize   → background-size ('cover' or 'auto 120%')
//
// Numbers can go outside 0-100 (e.g. 106% / -6%) — that's the
// "overshoot" baked into patterns 3-6 so the photo's intended edge
// lands at the viewport edge during the bright-visibility window
// (not during fade-out). See the preview file for the per-pattern
// design notes.
interface Pattern {
  sf: number;
  st: number;
  bp0: [number, number]; // [X%, Y%]
  bp1: [number, number];
  ox: string;            // CSS transform-origin X
  oy: string;            // CSS transform-origin Y
  bgSize: string;        // CSS background-size
}
const PATTERNS: Pattern[] = [
  // ── Final settings (premium quality, smooth motion) ──
  // Iteration history:
  //   1. Original: 1.0↔1.5 zoom, -6%/106% overshoots, ease-in-out
  //      @30fps. Cinematic but choppy and showed black bars on the
  //      first frame (photo edge sat inside the canvas at -6%).
  //   2. Tamed:   1.0↔1.3 zoom, 0%/100% edges, linear @30fps. Less
  //      cinematic, still choppy on diagonals.
  //   3. THIS:    1.0↔1.5 zoom, 0%/100% edges, LINEAR @60fps.
  //      • Full zoom range = premium feel.
  //      • 0%/100% endpoints = no black bars (photo always flush).
  //      • Linear easing = uniform velocity, no fast-middle spike.
  //      • 60fps = half the per-frame pixel displacement of 30fps,
  //        so smoothness wins despite the wider zoom range.
  //   No overshoots needed: with linear easing the destination edge
  //   reaches the canvas edge at the very end of the slot during
  //   fade-out, which is fine — by then the next photo is already
  //   fading in on top so the agent doesn't notice the "incomplete"
  //   pan. The whole slot is uniformly visible motion.

  // 1. Wide L→R + zoom IN. ox:100% anchors zoom to right edge.
  { sf: 1.0,  st: 1.50, bp0: [0, 50],   bp1: [100, 50], ox: '100%', oy: '50%',  bgSize: 'cover' },
  // 2. Wide R→L + zoom IN. ox:0% anchors zoom to left edge.
  { sf: 1.0,  st: 1.50, bp0: [100, 50], bp1: [0, 50],   ox: '0%',   oy: '50%',  bgSize: 'cover' },
  // 3. Wide L→R + zoom OUT. Starts zoomed on the left, pulls back
  //    wide while panning right. Photo edges flush at both ends.
  { sf: 1.50, st: 1.0,  bp0: [0, 50],   bp1: [100, 50], ox: '0%',   oy: '50%',  bgSize: 'cover' },
  // 4. Wide R→L + zoom OUT. Mirror of P3.
  { sf: 1.50, st: 1.0,  bp0: [100, 50], bp1: [0, 50],   ox: '100%', oy: '50%',  bgSize: 'cover' },
  // 5. Diagonal BL→TR + zoom OUT. Cinematic real-estate reveal —
  //    tight detail at bottom-left → wide vista at top-right.
  //    Opening bookend in PATTERN_ORDER.
  { sf: 1.50, st: 1.0,  bp0: [0, 100],  bp1: [100, 0],  ox: '0%',   oy: '100%', bgSize: 'auto 120%' },
  // 6. Diagonal BR→TL + zoom OUT. Closing bookend. Mirror of P5.
  { sf: 1.50, st: 1.0,  bp0: [100, 100],bp1: [0, 0],    ox: '100%', oy: '100%', bgSize: 'auto 120%' },
  // 7. Pure horizontal pan L→R, no zoom. Calm surveying.
  { sf: 1.0,  st: 1.0,  bp0: [0, 50],   bp1: [100, 50], ox: '50%',  oy: '50%',  bgSize: 'cover' },
  // 8. Pure horizontal pan R→L, no zoom. Mirror of P7.
  { sf: 1.0,  st: 1.0,  bp0: [100, 50], bp1: [0, 50],   ox: '50%',  oy: '50%',  bgSize: 'cover' },
];

// PATTERN_ORDER — NARRATIVE-ORDERED with cinematic bookends.
// Photo 0 → P5 (diagonal opener), Photo 7 → P6 (diagonal closer).
// No two adjacent photos from the same pattern family. See the
// preview file for the design rationale.
const PATTERN_ORDER = [4, 0, 6, 2, 1, 3, 7, 5];

/** Dev/debug override — when RENDER_PATTERN_OVERRIDE env is set to a
 *  number 0-7, ALL photos use that single pattern instead of the
 *  rotation. Lets you isolate which pattern looks bad without having
 *  to render multiple posts. Read at composition build time; null
 *  disables (normal PATTERN_ORDER rotation). */
const _overrideRaw = typeof process !== 'undefined' && process.env
  ? process.env.RENDER_PATTERN_OVERRIDE
  : undefined;
const PATTERN_OVERRIDE: number | null = (() => {
  if (!_overrideRaw) return null;
  const n = parseInt(_overrideRaw, 10);
  return Number.isFinite(n) && n >= 0 && n < PATTERNS.length ? n : null;
})();

export const SocialPostComposition: React.FC<SocialPostProps> = (props) => {
  const { photos, tone, aspectRatio, overlays } = props;
  const frame = useCurrentFrame();
  const { fps, durationInFrames, width, height } = useVideoConfig();
  const t = frame / fps; // current time in seconds

  const slotSec = SLOT_MS_BY_TONE[tone] / 1000;
  const overlapSec = slotSec * CROSSFADE_RATIO;
  const totalSec = durationInFrames / fps;
  const exitT = exitAtSec(totalSec);

  // Synchronized exit fade for every overlay element. Computed once so
  // each overlay's opacity envelope can multiply through it without
  // each piece needing to know the timing details.
  const exitAlpha = interpolate(
    t,
    [exitT, exitT + EXIT_FADE_SEC],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  return (
    <AbsoluteFill style={{ background: '#000000' }}>
      {/* ── Photo carousel layer ──
          Each photo gets its own absolute-positioned layer with:
            • Opacity envelope (fade in / hold / fade out for crossfade)
            • Ken Burns motion via background-position + scale,
              driven by the per-photo Pattern picked from PATTERN_ORDER
          Same CSS mechanics as the preview's vp-slot/vp-motion
          keyframes, so motion is pixel-identical between preview and
          rendered MP4. */}
      {photos.map((src, i) => {
        // Slot timing for this photo. First photo starts at 0; each
        // subsequent photo starts `slotSec - overlapSec` later so the
        // overlap creates the crossfade region.
        const start = i * (slotSec - overlapSec);
        const end = start + slotSec;

        // Opacity envelope:
        //   - rises 0→1 over the overlap window at the start
        //   - holds at 1 across the middle
        //   - falls 1→0 over the overlap window at the end
        // Two adjacent photos with overlapping fades sum to ~1.0
        // total brightness across the transition (LINEAR easing
        // chosen specifically for this crossfade-sum property).
        const opacity = interpolate(
          t,
          [start, start + overlapSec, end - overlapSec, end],
          [0, 1, 1, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
        );

        // Pick the per-photo motion pattern. Normally we use
        // PATTERN_ORDER (so photo 0 → P5, photo 7 → P6, etc).
        // Precedence (highest first):
        //   1. props.patternOverride — set per-render by the composer's
        //      P1-P8 test buttons, lets the agent isolate a pattern
        //      without restarting the worker.
        //   2. PATTERN_OVERRIDE — env var (RENDER_PATTERN_OVERRIDE),
        //      worker-wide fallback for debugging.
        //   3. PATTERN_ORDER rotation — normal production behavior.
        const propOverride =
          typeof props.patternOverride === 'number'
          && Number.isFinite(props.patternOverride)
          && props.patternOverride >= 0
          && props.patternOverride < PATTERNS.length
            ? props.patternOverride
            : null;
        const patternIdx = propOverride !== null
          ? propOverride
          : PATTERN_OVERRIDE !== null
            ? PATTERN_OVERRIDE
            : PATTERN_ORDER[i % PATTERN_ORDER.length]!;
        const p = PATTERNS[patternIdx]!;

        // Motion uses LINEAR easing — uniform velocity across the
        // whole slot. Decision rationale: ease-in-out concentrates
        // motion in the middle of each slot (peak velocity ~2× linear
        // at the same duration). At a wider zoom range that peak-mid
        // velocity feels too fast for the "medium / luxury" tones.
        // Linear keeps the same gentle pace from start to end, which
        // pairs better with the 1.0↔1.5 zoom range — the agent's eye
        // never has to chase a sudden mid-slot speed bump. No
        // overshoots in the PATTERNS table either, so the destination
        // edge is flush at the end-of-slot tail (which is during
        // fade-out — fine, next photo is already fading in over top).
        //
        // Remotion's interpolate() defaults to linear — omitting the
        // easing option leaves it linear.
        const scale = interpolate(t, [start, end], [p.sf, p.st], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
        });
        const bpX = interpolate(t, [start, end], [p.bp0[0], p.bp1[0]], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
        });
        const bpY = interpolate(t, [start, end], [p.bp0[1], p.bp1[1]], {
          extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
        });

        // Skip rendering entirely for invisible frames so headless
        // Chrome doesn't allocate texture memory for off-screen
        // images. Major perf win at high photo counts.
        if (opacity <= 0) return null;

        return (
          <AbsoluteFill key={`photo-${i}`} style={{ opacity }}>
            {/* background-image + background-position is the EXACT
                same mechanism the preview's vp-slot uses. CSS string
                values must match what the preview produces for bp0
                and bp1 — see PATTERNS above. */}
            <div
              style={{
                width: '100%',
                height: '100%',
                backgroundImage: `url("${src}")`,
                backgroundSize: p.bgSize,
                backgroundPosition: `${bpX}% ${bpY}%`,
                backgroundRepeat: 'no-repeat',
                transformOrigin: `${p.ox} ${p.oy}`,
                transform: `scale(${scale})`,
              }}
            />
          </AbsoluteFill>
        );
      })}

      {/* ── Bottom gradient layer ──
          Black-to-transparent gradient that fades photos into a dark
          area where the address/stats/price live. Pure CSS, no
          animation — fades in at the start, fades out at exit. */}
      <BottomGradient height={height} alpha={exitAlpha} />

      {/* ── Status pill (top-left) ──
          Slides in from the left at OVERLAY_ENTRANCE_SEC.status,
          fades out at exit. */}
      {overlays.status ? (
        <StatusPill
          text={overlays.status}
          bgColor={overlays.statusColor ?? '#5a52e0'}
          t={t}
          exitAlpha={exitAlpha}
        />
      ) : null}

      {/* ── Address (headline + subhead) ──
          Fades up at OVERLAY_ENTRANCE_SEC.address. Anchored to the
          upper portion of the bottom band. */}
      {(overlays.headline || overlays.subhead) ? (
        <AddressBlock
          headline={overlays.headline}
          subhead={overlays.subhead}
          t={t}
          exitAlpha={exitAlpha}
        />
      ) : null}

      {/* ── Stats pill (magazine style, left-aligned) ──
          Slides in from the right at OVERLAY_ENTRANCE_SEC.stats. */}
      {(overlays.beds || overlays.baths || overlays.sqft) ? (
        <StatsPill
          beds={overlays.beds}
          baths={overlays.baths}
          sqft={overlays.sqft}
          t={t}
          exitAlpha={exitAlpha}
        />
      ) : null}

      {/* ── Price (largest, bottom) ──
          Rises up from below at OVERLAY_ENTRANCE_SEC.price. */}
      {overlays.price ? (
        <PriceBlock
          text={overlays.price}
          t={t}
          exitAlpha={exitAlpha}
        />
      ) : null}
    </AbsoluteFill>
  );
};

// ── Sub-components ───────────────────────────────────────────────────

const BottomGradient: React.FC<{ height: number; alpha: number }> = ({ height, alpha }) => {
  // Matches the preview's overlay gradient verbatim — full-frame absolute
  // fill with a soft black wash that fades out at 60% up from the
  // bottom. Previous version (37% tall, 94%→65% black) was way too
  // heavy compared to the preview's 75%→25% taper. The gradient is a
  // background for legibility, not a visual element of its own.
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity: alpha,
        background:
          'linear-gradient(to top, rgba(0,0,0,.75) 0%, rgba(0,0,0,.25) 35%, transparent 60%)',
        pointerEvents: 'none',
      }}
    />
  );
};

const StatusPill: React.FC<{ text: string; bgColor: string; t: number; exitAlpha: number }> = ({
  text,
  bgColor,
  t,
  exitAlpha,
}) => {
  // Slide in from the LEFT with the preview's bouncy overshoot.
  // Preview uses `cubic-bezier(.2, .85, .3, 1.05)` — the 1.05 on the
  // fourth param means the curve overshoots its target then settles,
  // giving the pill a tiny "snap into place" feel.
  const start = OVERLAY_ENTRANCE_SEC.status;
  const end = start + ENTRANCE_DURATION_SEC.status;
  const bouncy = Easing.bezier(0.2, 0.85, 0.3, 1.05);
  const slideX = interpolate(
    t,
    [start, end],
    [-60, 0],
    { easing: bouncy, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const fade = interpolate(
    t,
    [start, start + 0.15],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  return (
    <div
      style={{
        // top: 150 matches the price's bottom: 150 — symmetric vertical
        // breathing room on the rendered MP4. Equally important: at
        // top: 60 the pill landed UNDER Instagram's account-info overlay
        // (IG covers ~70-90px at the top of every video). Pushing the
        // pill to 150 puts it clear of that overlay.
        position: 'absolute',
        top: 150,
        left: 60,
        padding: '16px 26px',
        background: bgColor,
        color: '#ffffff',
        fontFamily: "'Open Sans', 'Helvetica Neue', Arial, sans-serif",
        fontSize: 30,
        fontWeight: 800,
        letterSpacing: 3,
        textTransform: 'uppercase',
        borderRadius: 10,
        boxShadow: '0 8px 22px rgba(0,0,0,.5)',
        whiteSpace: 'nowrap',
        transform: `translateX(${slideX}px)`,
        opacity: fade * exitAlpha,
      }}
    >
      {text}
    </div>
  );
};

const AddressBlock: React.FC<{ headline?: string; subhead?: string; t: number; exitAlpha: number }> = ({
  headline,
  subhead,
  t,
  exitAlpha,
}) => {
  // Fade-up entrance — matches preview's vp-address easing
  // (ease-in-out). Symmetric acceleration in/out so the address
  // "settles" softly rather than snapping.
  const start = OVERLAY_ENTRANCE_SEC.address;
  const easeInOut = Easing.bezier(0.42, 0, 0.58, 1);
  const fade = interpolate(
    t,
    [start, start + ENTRANCE_DURATION_SEC.address],
    [0, 1],
    { easing: easeInOut, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const slideY = interpolate(
    t,
    [start, start + ENTRANCE_DURATION_SEC.address],
    [16, 0],
    { easing: easeInOut, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  // Three-block stack anchored to the bottom. Spacing tuned so each
  // block has visible breathing room without crowding (~60-70px of
  // gap between blocks) AND so the entire stack stays inside the
  // top ~75% of the frame, leaving a "safe zone" at the very bottom
  // for native player controls (HTML5, TikTok, IG, etc. all auto-show
  // a ~50-80px control bar at the bottom on tap/hover).
  return (
    <div
      style={{
        position: 'absolute',
        left: 60,
        right: 60,
        // Tightened from 480 to 430 to balance the gap above the
        // stats pill. Combined with stats at bottom 268, the gap
        // above stats now matches the gap below it (~40px each).
        bottom: 430,
        opacity: fade * exitAlpha,
        transform: `translateY(${slideY}px)`,
        color: '#ffffff',
        fontFamily: "'Open Sans', 'Helvetica Neue', Arial, sans-serif",
      }}
    >
      {headline ? (
        <div
          style={{
            // 60px instead of 72 — at 1080-wide canvas that's 5.6%,
            // matching the preview's relative scale of headline-to-frame.
            fontSize: 60,
            fontWeight: 800,
            lineHeight: 1.05,
            letterSpacing: -1,
            textShadow: '0 3px 14px rgba(0,0,0,.6)',
          }}
        >
          {headline}
        </div>
      ) : null}
      {subhead ? (
        <div
          style={{
            // Bumped 36 → 42 per feedback (still felt small under
            // the headline). Now ratio 60:42 = 0.70 which is closer
            // to "comfortable subhead" than the preview's tighter
            // 0.60 — but the preview's frame is much smaller in
            // pixels so 0.60 there feels right; bigger value here.
            fontSize: 42,
            fontWeight: 500,
            opacity: 0.92,
            marginTop: 12,
            textShadow: '0 2px 8px rgba(0,0,0,.5)',
          }}
        >
          {subhead}
        </div>
      ) : null}
    </div>
  );
};

const StatsPill: React.FC<{ beds?: number; baths?: number; sqft?: number; t: number; exitAlpha: number }> = ({
  beds,
  baths,
  sqft,
  t,
  exitAlpha,
}) => {
  // Slide in from the RIGHT — preview uses EASE-OUT (`vp-stats`),
  // which decelerates as it arrives. Stats "settle" gently into
  // place rather than crashing in.
  const start = OVERLAY_ENTRANCE_SEC.stats;
  const easeOut = Easing.bezier(0, 0, 0.58, 1);
  const fade = interpolate(
    t,
    [start, start + 0.2],
    [0, 1],
    { easing: easeOut, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const slideX = interpolate(
    t,
    [start, start + ENTRANCE_DURATION_SEC.stats],
    [80, 0],
    { easing: easeOut, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  const items: Array<{ n: string; l: string }> = [];
  if (beds && beds > 0) items.push({ n: String(beds), l: beds > 1 ? 'Beds' : 'Bed' });
  if (baths && baths > 0) items.push({ n: String(baths), l: baths > 1 ? 'Baths' : 'Bath' });
  if (sqft && sqft > 0) items.push({ n: sqft.toLocaleString('en-US'), l: 'Sq Ft' });

  // Stats pill sits between address (above) and price (below) with
  // balanced ~40px gaps on either side. Tightened from earlier values
  // (60/72px gaps) per agent feedback that the spacing felt loose.
  // Background transparency at .65 — glass-like, not solid black.
  return (
    <div
      style={{
        position: 'absolute',
        left: 60,
        bottom: 268,
        opacity: fade * exitAlpha,
        transform: `translateX(${slideX}px)`,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 32,
          padding: '20px 32px',
          background: 'rgba(15,23,32,.65)',
          borderRadius: 12,
          color: '#ffffff',
          fontFamily: "'Open Sans', 'Helvetica Neue', Arial, sans-serif",
        }}
      >
        {items.map((item, i) => (
          <React.Fragment key={item.l}>
            {i > 0 ? (
              // Bumped dot from 7 → 12 per feedback; was getting lost
              // between the larger stat blocks.
              <span style={{ width: 12, height: 12, borderRadius: '50%', background: 'rgba(244,189,88,.7)' }} />
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
              <span style={{ fontSize: 44, fontWeight: 800, letterSpacing: -0.5 }}>{item.n}</span>
              <span
                style={{
                  // Bumped from 24 → 28 per feedback; the gold label
                  // looked too small relative to the white number.
                  // Now matches the preview's stat-number:label ratio
                  // (15:8.5 = 1.76 in preview; 44:28 ≈ 1.57 here, closer).
                  fontSize: 28,
                  fontWeight: 700,
                  color: 'rgba(244,189,88,.95)',
                  letterSpacing: 3,
                  textTransform: 'uppercase',
                  marginTop: 10,
                }}
              >
                {item.l}
              </span>
            </div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

const PriceBlock: React.FC<{ text: string; t: number; exitAlpha: number }> = ({ text, t, exitAlpha }) => {
  // Rise from below with EASE-OUT — preview's `vp-price` matches.
  // Same deceleration profile as the stats pill: arrives fast and
  // settles smoothly.
  const start = OVERLAY_ENTRANCE_SEC.price;
  const easeOut = Easing.bezier(0, 0, 0.58, 1);
  const fade = interpolate(
    t,
    [start, start + 0.2],
    [0, 1],
    { easing: easeOut, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const slideY = interpolate(
    t,
    [start, start + ENTRANCE_DURATION_SEC.price],
    [30, 0],
    { easing: easeOut, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  // Price — the visual hero of the bottom band. Sits ~150px above
  // the bottom edge to clear native HTML5 / TikTok / IG player
  // controls (typically 40-80px tall when shown on tap). Most of the
  // viewing experience controls are auto-hidden and the price is
  // fully visible; brief overlap when the user interacts with the
  // scrubber is standard across the industry.
  return (
    <div
      style={{
        position: 'absolute',
        left: 60,
        right: 60,
        bottom: 150,
        opacity: fade * exitAlpha,
        transform: `translateY(${slideY}px)`,
        color: '#ffffff',
        fontFamily: "'Open Sans', 'Helvetica Neue', Arial, sans-serif",
        // Slight reduction from 84 → 78 per feedback. Preview ratio
        // headline:price = 0.71 (20:28); we now have 60:78 = 0.77,
        // still bigger than the headline but less aggressive.
        fontSize: 78,
        fontWeight: 800,
        letterSpacing: -1.5,
        textShadow: '0 3px 14px rgba(0,0,0,.6)',
      }}
    >
      {text}
    </div>
  );
};
