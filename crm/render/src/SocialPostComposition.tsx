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
  Img,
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
          Each photo gets its own absolute-positioned layer with its
          own opacity envelope. The envelopes overlap by `overlapSec`
          so adjacent photos crossfade rather than hard-cut. */}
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
        // total brightness across the transition (linear easing
        // chosen specifically for this property).
        const opacity = interpolate(
          t,
          [start, start + overlapSec, end - overlapSec, end],
          [0, 1, 1, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
        );

        // ── Ken Burns drift ──
        // Matches the preview's `vp-motion` keyframe range. The
        // preview scales 1.0 → 1.18 over the slot and translates
        // ~12-15% of the frame dimension (significant drift, very
        // visible motion). Earlier values (scale 1.12, ±30px) were
        // way too subtle — the rendered video felt static compared
        // to the preview because each photo barely moved.
        //
        // 8 pattern cycle mirrors PATTERN_ORDER in social-marketing.jsx:
        //   0: pan left-to-right, slow zoom in
        //   1: pan right-to-left, zoom in
        //   2: pan left-to-right, zoom out
        //   3: pan right-to-left, zoom out
        //   4: diagonal BL→TR, zoom out
        //   5: diagonal BR→TL, zoom out
        //   6: pure pan L→R, no zoom
        //   7: pure pan R→L, no zoom
        // We pick by (i % 8). The preview interleaves these to keep
        // adjacent photos from feeling identical; same logic here.
        const pattern = i % 8;
        const drift = 0.12; // 12% of dimension — visible but not jarring
        const driftPx = Math.min(width, height) * drift;
        const zoomFrom = pattern <= 1 ? 1.0 : pattern <= 3 ? 1.18 : pattern <= 5 ? 1.15 : 1.0;
        const zoomTo   = pattern <= 1 ? 1.18 : pattern <= 3 ? 1.0  : pattern <= 5 ? 1.0  : 1.0;
        const scale = interpolate(
          t,
          [start, end],
          [zoomFrom, zoomTo],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
        );
        // tx/ty directions: each pattern has a (start, end) offset pair.
        const txDir: [number, number] =
          pattern === 0 ? [-driftPx,  driftPx] :   // L→R
          pattern === 1 ? [ driftPx, -driftPx] :   // R→L
          pattern === 2 ? [-driftPx,  driftPx] :
          pattern === 3 ? [ driftPx, -driftPx] :
          pattern === 4 ? [-driftPx,  driftPx] :   // diagonal BL→TR
          pattern === 5 ? [ driftPx, -driftPx] :   // diagonal BR→TL
          pattern === 6 ? [-driftPx,  driftPx] :
                          [ driftPx, -driftPx];
        const tyDir: [number, number] =
          pattern === 4 ? [ driftPx, -driftPx] :   // BL→TR: y goes UP (negative)
          pattern === 5 ? [-driftPx,  driftPx] :   // BR→TL: y goes DOWN
                          [0, 0];
        const tx = interpolate(t, [start, end], txDir, { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        const ty = interpolate(t, [start, end], tyDir, { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

        // Skip rendering entirely for invisible frames so headless
        // Chrome doesn't allocate texture memory for off-screen
        // images. Major perf win at high photo counts.
        if (opacity <= 0) return null;

        return (
          <AbsoluteFill key={`photo-${i}`} style={{ opacity }}>
            <Img
              src={src}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: `scale(${scale}) translate(${tx}px, ${ty}px)`,
                transformOrigin: 'center center',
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
  // Gradient occupies the bottom ~37% of the frame. Sized to cover the
  // address/stats/price stack with room above for the upper text to
  // fade out against a partial gradient.
  const bandHeight = Math.round(height * 0.37);
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: bandHeight,
        opacity: alpha,
        background:
          'linear-gradient(to top, rgba(0,0,0,.94) 0%, rgba(0,0,0,.65) 55%, rgba(0,0,0,0) 100%)',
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
  // Slide in from the LEFT — the pill starts off-screen (translateX < 0)
  // and slides to its resting position. Matches preview's vp-status
  // translateX(-30 → 0) plus a slight overshoot via cubic-bezier.
  const start = OVERLAY_ENTRANCE_SEC.status;
  const end = start + ENTRANCE_DURATION_SEC.status;
  const slideX = interpolate(
    t,
    [start, end],
    [-60, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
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
        position: 'absolute',
        top: 60,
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
  // Fade-up entrance — matches preview's vp-address (opacity + slight
  // translateY). Anchored ~520px from the bottom (above stats + price).
  const start = OVERLAY_ENTRANCE_SEC.address;
  const fade = interpolate(
    t,
    [start, start + ENTRANCE_DURATION_SEC.address],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const slideY = interpolate(
    t,
    [start, start + ENTRANCE_DURATION_SEC.address],
    [16, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  // Anchored ABOVE the stats pill. Spacing values are tuned so the
  // three blocks (address → stats → price) sit close together with
  // ~24px gaps, matching the preview's flex-column gap:12 (scaled up
  // for the larger canvas).
  return (
    <div
      style={{
        position: 'absolute',
        left: 60,
        right: 60,
        bottom: 348,
        opacity: fade * exitAlpha,
        transform: `translateY(${slideY}px)`,
        color: '#ffffff',
        fontFamily: "'Open Sans', 'Helvetica Neue', Arial, sans-serif",
      }}
    >
      {headline ? (
        <div
          style={{
            fontSize: 72,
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
            // Subhead bumped to 44px (was 28). Preview's headline:subhead
            // ratio is ~0.6 — at 72px headline that's 43px subhead.
            fontSize: 44,
            fontWeight: 500,
            opacity: 0.90,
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
  // Slide in from the RIGHT — preview's vp-stats translateX(40 → 0).
  // Magazine-style pill: bold number above gold uppercase label.
  const start = OVERLAY_ENTRANCE_SEC.stats;
  const fade = interpolate(
    t,
    [start, start + 0.2],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const slideX = interpolate(
    t,
    [start, start + ENTRANCE_DURATION_SEC.stats],
    [80, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  const items: Array<{ n: string; l: string }> = [];
  if (beds && beds > 0) items.push({ n: String(beds), l: beds > 1 ? 'Beds' : 'Bed' });
  if (baths && baths > 0) items.push({ n: String(baths), l: baths > 1 ? 'Baths' : 'Bath' });
  if (sqft && sqft > 0) items.push({ n: sqft.toLocaleString('en-US'), l: 'Sq Ft' });

  // Stats pill sits between address (above) and price (below).
  // Sized so it touches close to both — gaps ~24px on either side.
  // Numbers/labels bumped 36/16 → 52/24 to match preview proportions
  // (preview's stats number is ~75% of headline size).
  return (
    <div
      style={{
        position: 'absolute',
        left: 60,
        bottom: 220,
        opacity: fade * exitAlpha,
        transform: `translateX(${slideX}px)`,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 40,
          padding: '22px 36px',
          background: 'rgba(15,23,32,.85)',
          borderRadius: 12,
          color: '#ffffff',
          fontFamily: "'Open Sans', 'Helvetica Neue', Arial, sans-serif",
        }}
      >
        {items.map((item, i) => (
          <React.Fragment key={item.l}>
            {i > 0 ? (
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'rgba(244,189,88,.7)' }} />
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
              <span style={{ fontSize: 52, fontWeight: 800, letterSpacing: -0.5 }}>{item.n}</span>
              <span
                style={{
                  fontSize: 24,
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
  // Rise from below — preview's vp-price translateY(20 → 0).
  const start = OVERLAY_ENTRANCE_SEC.price;
  const fade = interpolate(
    t,
    [start, start + 0.2],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const slideY = interpolate(
    t,
    [start, start + ENTRANCE_DURATION_SEC.price],
    [30, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  // Price sits at the very bottom — largest visual emphasis, matches
  // the preview where price is ~1.4× the headline size.
  return (
    <div
      style={{
        position: 'absolute',
        left: 60,
        right: 60,
        bottom: 90,
        opacity: fade * exitAlpha,
        transform: `translateY(${slideY}px)`,
        color: '#ffffff',
        fontFamily: "'Open Sans', 'Helvetica Neue', Arial, sans-serif",
        fontSize: 100,
        fontWeight: 800,
        letterSpacing: -2,
        textShadow: '0 3px 14px rgba(0,0,0,.6)',
      }}
    >
      {text}
    </div>
  );
};
