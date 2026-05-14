/**
 * social_post → Shotstack edit JSON translator.
 *
 * Source of truth for "what the rendered MP4 looks like." Mirrors the
 * preview engine in crm/js/social-marketing.jsx as closely as
 * Shotstack's built-in effects allow.
 *
 * Where the preview uses CSS animations with custom bp/scale keyframes,
 * Shotstack's free tier accepts built-in `effect` presets (zoomIn,
 * slideLeft, etc.). The mapping below is the closest preset per
 * pattern. Pixel-perfect match (custom keyframe transforms) is a
 * follow-up optimization — for v1 the preset mapping is good enough
 * that an agent who watched the preview sees a very similar MP4.
 *
 * Things deliberately out of scope for v1:
 *   • Status / headline / subhead / price / stats overlays. Shotstack
 *     supports HTML assets (full CSS) for this, but it requires us to
 *     ship a styled HTML template per overlay. Scoping to "render the
 *     photo carousel with motion" first; overlays land in Stage 2b.
 *   • Voiceover audio (Stage 3 ships ElevenLabs + this stage muxes it in).
 *   • Music track (Stage 4).
 *   • Agent end card (Stage 2b — same HTML approach as overlays).
 *
 * What IS in scope:
 *   • Each photo as an image clip with the right slot duration.
 *   • Ken Burns motion via Shotstack preset effects.
 *   • Crossfade in/out between photos.
 *   • Correct aspect ratio / output dimensions.
 *   • PATTERN_ORDER interleave (so consecutive photos cross family).
 */
import type { ShotstackEdit, ShotstackClip, ShotstackTrack } from './shotstack.js';

// ── Pattern mapping ─────────────────────────────────────────────────────────
// 8 patterns × Shotstack preset effects. Pixel-perfect match isn't
// possible without per-frame transforms (Stage 2b); these are the
// closest built-in approximations.
//
// Pattern index here matches crm/js/social-marketing.jsx PATTERNS array.
const PATTERN_TO_SHOTSTACK_EFFECT: ShotstackClip['effect'][] = [
  'slideLeft',        // P1: H L→R + zoom IN  — slide-left effect pans right→left across photo (combined with zoom in)
  'slideRight',       // P2: H R→L + zoom IN
  'slideLeftSlow',    // P3: H L→R + zoom OUT (slower pace approximates zoom-out feel)
  'slideRightSlow',   // P4: H R→L + zoom OUT
  'zoomOut',          // P5: D BL→TR + zoom OUT (closest preset)
  'zoomOutFast',      // P6: D BR→TL + zoom OUT
  'slideLeft',        // P7: pure H pan L→R, no zoom
  'slideRight',       // P8: pure H pan R→L, no zoom
];

// Same interleave that the preview uses (PATTERN_ORDER in social-marketing.jsx).
// Photo at position i uses PATTERNS[PATTERN_ORDER[i % 8]].
const PATTERN_ORDER = [4, 0, 6, 2, 1, 3, 7, 5];

// Tone slot durations — must match the preview's TONE_PRESETS exactly.
const SLOT_MS_BY_TONE: Record<string, number> = {
  energetic: 4500,
  cinematic: 6000,
  luxury:    7500,
};

// Volume maps — translate the composer's 3-step slider to Shotstack's
// 0..1 linear volume scale. The mapping isn't 1:1 with the preview's
// HTML5 audio values (0.08/0.20/0.40) because Shotstack's volume scale
// attenuates more aggressively at the compositor stage — empirically
// we need to roughly 2-2.5x the browser value to land at the same
// perceived loudness. These maps came from A/B testing the rendered
// MP4 against the live preview.
//
// MUSIC (no voiceover present):
//   low    → 0.30  (quiet background, "music while you work" energy)
//   medium → 0.65  (clearly audible foreground — matches preview default)
//   high   → 1.00  (full source level, hero music feel)
//
// MUSIC (ducked under voiceover): same shape, attenuated ~0.4x so
// dialogue cuts through. Standard broadcast mixing convention.
const MUSIC_VOLUME_NO_VOICE: Record<string, number> = { low: 0.30, medium: 0.65, high: 1.00 };
const MUSIC_VOLUME_WITH_VOICE: Record<string, number> = { low: 0.10, medium: 0.25, high: 0.40 };
// VOICE: source level by default; "low" trims down for whispery posts,
// "high" caps at full source (you can't go above 1.0 without amp).
const VOICE_VOLUME_LEVELS: Record<string, number> = { low: 0.60, medium: 0.85, high: 1.00 };

// Crossfade duration in seconds. Matches preview's 2% lifecycle fade.
function crossfadeSecondsForTone(tone: string): number {
  const slot = SLOT_MS_BY_TONE[tone] ?? SLOT_MS_BY_TONE.cinematic!;
  // 2% of cycle, where cycle = totalSlots * slot. We use slot * 0.2
  // here (20% of slot) as the equivalent crossfade duration. Matches
  // the preview's "transition feels ~20% of the slot" relationship.
  return Math.round((slot * 0.2) / 100) / 10;  // round to 0.1s
}

/**
 * Source-of-truth shape for a post → render call. We pull only the
 * fields needed for the render to keep this function pure / testable.
 */
export interface RenderInput {
  postId: string;
  photos: string[];           // ordered, INCLUDED photos only (already filtered + ordered by frontend / picker)
  tone: string;               // 'energetic' | 'cinematic' | 'luxury'
  aspectRatio: '9:16' | '1:1' | '16:9';
  callbackUrl?: string;       // public webhook URL Shotstack will POST to when done
  // Stage 4 music. Public URL of the MP3 to play under the carousel.
  // Optional — when undefined, the render goes out silent (a fine
  // result for "no music" or when no library file is on disk).
  musicUrl?: string;
  // Stage 3 voiceover audio. Public URL of the WAV/MP3 narration.
  // When present we mix it ABOVE the music layer and the music is
  // attenuated (-9dB to make space for the voice).
  voiceoverUrl?: string;
  // Composer-time volume preferences (3-step slider in the UI). These
  // map to Shotstack's 0..1 linear volume scale so the rendered MP4
  // matches the loudness the agent heard in the preview. Default
  // 'medium' matches the composer's initial slider position.
  musicVolume?: 'low' | 'medium' | 'high';
  voiceVolume?: 'low' | 'medium' | 'high';
  // Stage 2b overlays — text composited on top of the photo carousel.
  // Mirrors the AnimatedPostPreview's bottom-band layout: address
  // (headline + subhead) → stats (bed/bath/sqft magazine row) →
  // price. Each field is optional. The render route already resolves
  // headline/subhead with listing.addr/city fallbacks (matching the
  // preview's resolvedHeadline / resolvedSubhead logic) so we don't
  // need separate address/city fields here.
  overlays?: {
    status?:   string;  // top-left pill (e.g., "JUST LISTED")
    statusColor?: string; // hex color for the pill bg (default brand purple)
    headline?: string;  // big bold line (custom_headline || listing.addr)
    subhead?:  string;  // smaller line under headline (custom_subhead || listing.city)
    beds?:     number;  // stats — rendered magazine-style with gold labels
    baths?:    number;
    sqft?:     number;
    price?:    string;  // formatted price string (e.g., "$12.5M" or "Inquire")
  };
}

// Minimal HTML escape — Shotstack's HTML asset accepts user content,
// so we lock down the four characters that could break out of attribute
// or element contexts. Keeps the overlay safe even if a listing has
// "<" or "&" in its address.
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Build the overlay clips that composite status pill + address + price
 * + stats on top of the photo carousel. Returns an array of clips —
 * 0 if no overlay fields are populated, or 2 (status + info band) when
 * there's anything to show.
 *
 * Why multiple clips instead of a single full-frame HTML overlay:
 *
 * Our first pass used ONE 1080×1920 HTML clip with absolute-positioned
 * children (status pill top-left, info band bottom). Shotstack rendered
 * the HTML but composited it at the CENTER of the output frame at a
 * size smaller than the canvas — so the pill ended up roughly mid-
 * frame and the gradient band sat halfway up. (Suspected cause:
 * Shotstack's HTML asset has an internal max viewport size, OR the
 * compositor applies a "fit to clip" rule that ignores the HTML's
 * declared width/height.)
 *
 * The reliable pattern is multiple SMALL HTML clips, each positioned
 * via the clip's top-level `position` + `offset`. Shotstack composites
 * each at its declared anchor, no surprises. We render:
 *
 *   • Status pill — small clip, ~600×120, anchored topLeft, offset 60px
 *     in from corner.
 *   • Info band — wide clip, full output width × ~500px, anchored
 *     bottom, no offset (sits flush at the bottom edge).
 *
 * Each clip's HTML is just the relevant block (no absolute positioning
 * inside), so what we describe in CSS is what gets rendered.
 */
function buildOverlayClips(input: RenderInput, totalSec: number): ShotstackClip[] {
  const ov = input.overlays;
  if (!ov) return [];
  const { status, statusColor, headline, subhead, beds, baths, sqft, price } = ov;
  const hasStats = (beds && beds > 0) || (baths && baths > 0) || (sqft && sqft > 0);
  if (!status && !headline && !subhead && !hasStats && !price) return [];

  const clips: ShotstackClip[] = [];
  const outW = input.aspectRatio === '16:9' ? 1920 : 1080;
  const pillBg = statusColor || '#5a52e0';

  // ── Animation choreography ──
  // Mirror the AnimatedPostPreview's per-element cascade so the
  // rendered MP4 reads as "the preview, but rendered." The preview's
  // CSS keyframes stagger entries at 4/3/7/10% of the cycle; here we
  // stagger by absolute seconds since Shotstack clips use real time.
  //
  // Stagger START times (when each element begins entering):
  //   • status pill — 0.2s (immediate-ish, slides in from left)
  //   • address    — 0.6s (fades up)
  //   • stats      — 1.0s (slides in from right)
  //   • price      — 1.4s (rises up from below)
  // All four hold from their entrance through TOTAL - 1.0s, then fade
  // out together over the final second. Synchronized exit matches the
  // preview's vp-address / vp-stats / vp-price keyframes which all
  // fade together at ~84% of the cycle.
  //
  // Direction-matching transitions:
  //   • slideRight (in) — enters from the left  → preview's vp-status translateX(-30 → 0)
  //   • fade       (in) — gentle fade-up        → preview's vp-address translateY(8 → 0) + opacity
  //   • slideLeft  (in) — enters from the right → preview's vp-stats translateX(40 → 0)
  //   • slideUp    (in) — rises from below      → preview's vp-price translateY(20 → 0)
  // All use fade (out) so the exit is consistent regardless of entrance.
  //
  // The end time we pick (TOTAL - 1.0) means overlays disappear ~1s
  // before the video ends, leaving a beat of pure photo at the very
  // end. Matches the preview's fade-before-end-card timing even
  // though we don't render an end card yet.
  const exitAt = Math.max(totalSec - 1, totalSec * 0.5);
  const T_STATUS  = 0.2;
  const T_ADDRESS = 0.6;
  const T_STATS   = 1.0;
  const T_PRICE   = 1.4;

  // ── Bottom-band background gradient ──
  // Sits BEHIND the address/stats/price clips so they stay readable
  // against any photo. Pre-rendered HTML clip with a vertical
  // gradient from solid black at the very bottom to fully transparent
  // toward the top. No animation — just a slow fade-in at start, fade
  // out at end so it doesn't pop on/off.
  const hasBand = headline || subhead || hasStats || price;
  if (hasBand) {
    const gradHtml = `<div class="grad"></div>`;
    const gradCss = `
body, html { margin: 0; padding: 0; background: transparent; }
.grad {
  width: ${outW}px;
  height: 700px;
  background: linear-gradient(to top, rgba(0,0,0,.94) 0%, rgba(0,0,0,.65) 55%, rgba(0,0,0,0) 100%);
}`.trim();
    clips.push({
      asset: {
        type: 'html',
        html: gradHtml,
        css: gradCss,
        width: outW,
        height: 700,
        background: 'transparent',
      } as ShotstackClip['asset'],
      start: 0,
      length: exitAt + 1,
      position: 'bottom',
      transition: { in: 'fade', out: 'fade' },
    });
  }

  // ── Address block (headline + subhead) ──
  // Three bottom-anchored clips that stack vertically. The y-offsets
  // were tuned empirically because Shotstack's `position: bottom`
  // anchors the clip's CENTER (not its top or bottom edge), so the
  // clip extends ~half its height above the offset point and half
  // below. Tighter offsets caused overlap; these values give clean
  // separation on 9:16:
  //
  //                  offset y   clip height   visible band (from bottom)
  //   Price          0.04        120          ~30–150 px
  //   Stats          0.20        140          ~320–460 px
  //   Address        0.35        220          ~560–780 px
  if (headline || subhead) {
    const addrHtml = `
<div class="addr">
  ${headline ? `<div class="hl">${escapeHtml(headline)}</div>` : ''}
  ${subhead ? `<div class="sh">${escapeHtml(subhead)}</div>` : ''}
</div>`.trim();
    const addrCss = `
body, html { margin: 0; padding: 0; background: transparent; font-family: 'Open Sans', 'Helvetica Neue', Arial, sans-serif; color: #ffffff; }
.addr { padding: 0 70px; }
.hl { font-size: 64px; font-weight: 800; line-height: 1.05; letter-spacing: -1px; text-shadow: 0 3px 14px rgba(0,0,0,.6); }
.sh { font-size: 28px; font-weight: 500; opacity: .88; margin-top: 8px; text-shadow: 0 2px 8px rgba(0,0,0,.5); }
`.trim();
    clips.push({
      asset: {
        type: 'html',
        html: addrHtml,
        css: addrCss,
        width: outW,
        height: 220,
        background: 'transparent',
      } as ShotstackClip['asset'],
      start: T_ADDRESS,
      length: exitAt - T_ADDRESS,
      position: 'bottom',
      offset: { x: 0, y: 0.35 },
      // Soft fade-up — matches preview's vp-address (opacity 0→1 +
      // translateY 8px→0). Shotstack's fade is straight opacity but
      // perceptually similar at this scale.
      transition: { in: 'fade', out: 'fade' },
    });
  }

  // ── Stats pill (magazine style) ──
  // Anchored bottom-LEFT so it hugs the left edge (matches preview's
  // align-self: flex-start). Numbers stacked above gold uppercase
  // labels, gold dots between stats.
  if (hasStats) {
    const statsBlocks: string[] = [];
    if (beds && beds > 0) {
      statsBlocks.push(`<div class="stat"><div class="n">${beds}</div><div class="l">Bed${beds > 1 ? 's' : ''}</div></div>`);
    }
    if (baths && baths > 0) {
      statsBlocks.push(`<div class="stat"><div class="n">${baths}</div><div class="l">Bath${baths > 1 ? 's' : ''}</div></div>`);
    }
    if (sqft && sqft > 0) {
      statsBlocks.push(`<div class="stat"><div class="n">${sqft.toLocaleString('en-US')}</div><div class="l">Sq Ft</div></div>`);
    }
    const statsInnerHtml = statsBlocks.join('<span class="dot"></span>');
    const statsHtml = `<div class="wrap"><div class="stats">${statsInnerHtml}</div></div>`;
    // CSS uses explicit margins instead of flex `gap` because some
    // Shotstack HTML render workers run an older Chromium without
    // gap support on flexbox. We saw stats collapse to a single
    // visible item earlier — likely a gap parsing failure dropping
    // the row layout. Margins are universally supported.
    const statsCss = `
body, html { margin: 0; padding: 0; background: transparent; font-family: 'Open Sans', 'Helvetica Neue', Arial, sans-serif; color: #ffffff; }
.wrap { padding-left: 70px; }
.stats {
  display: inline-block;
  padding: 18px 28px;
  background: rgba(15,23,32,.85);
  border-radius: 10px;
  white-space: nowrap;
}
.stat { display: inline-block; vertical-align: middle; text-align: center; line-height: 1; }
.stat + .dot, .dot + .stat { margin-left: 24px; }
.stat .n { display: block; font-size: 36px; font-weight: 800; color: #ffffff; letter-spacing: -.5px; }
.stat .l { display: block; font-size: 16px; font-weight: 700; color: rgba(244,189,88,.95); letter-spacing: 2.5px; text-transform: uppercase; margin-top: 7px; }
.dot { display: inline-block; vertical-align: middle; width: 6px; height: 6px; border-radius: 50%; background: rgba(244,189,88,.7); }
`.trim();
    clips.push({
      asset: {
        type: 'html',
        html: statsHtml,
        css: statsCss,
        width: outW,
        height: 140,
        background: 'transparent',
      } as ShotstackClip['asset'],
      start: T_STATS,
      length: exitAt - T_STATS,
      position: 'bottom',
      offset: { x: 0, y: 0.20 },
      // slideLeft (in) — clip enters from the RIGHT and slides left
      // into position. Matches preview's vp-stats translateX(40 → 0).
      transition: { in: 'slideLeft', out: 'fade' },
    });
  }

  // ── Price block ──
  // The biggest visual hit, anchored at the very bottom with a slight
  // inset. Slides up from below (matches preview's vp-price
  // translateY(20 → 0)).
  if (price) {
    const priceHtml = `<div class="price">${escapeHtml(price)}</div>`;
    const priceCss = `
body, html { margin: 0; padding: 0; background: transparent; font-family: 'Open Sans', 'Helvetica Neue', Arial, sans-serif; color: #ffffff; }
.price {
  padding: 0 70px;
  font-size: 64px;
  font-weight: 800;
  letter-spacing: -1.5px;
  text-shadow: 0 3px 14px rgba(0,0,0,.6);
}`.trim();
    clips.push({
      asset: {
        type: 'html',
        html: priceHtml,
        css: priceCss,
        width: outW,
        height: 120,
        background: 'transparent',
      } as ShotstackClip['asset'],
      start: T_PRICE,
      length: exitAt - T_PRICE,
      position: 'bottom',
      offset: { x: 0, y: 0.04 },
      transition: { in: 'slideUp', out: 'fade' },
    });
  }

  // ── Status pill (top-left) ──
  // Built LAST so it lands on top of the track stack — Shotstack
  // composites tracks in array order with track[0] on top, so we
  // push the most-foreground element first… actually wait, since
  // overlays end up on their own tracks via the caller, the visual
  // z-order on the screen is determined by the TRACK array order in
  // buildShotstackEdit (each clip gets its own track). Pushing status
  // last in this array means it ends up in a later track index,
  // which is DRAWN UNDER per Shotstack semantics. But the status pill
  // is in the top-left corner — it physically doesn't overlap with
  // the bottom-band elements, so z-order doesn't matter visually.
  // Leaving it last for code readability (corner element last).
  if (status) {
    const statusHtml = `<div class="pill">${escapeHtml(status)}</div>`;
    const statusCss = `
body, html { margin: 0; padding: 0; background: transparent; }
.pill {
  display: inline-block;
  padding: 16px 26px;
  background: ${pillBg};
  color: #ffffff;
  font-family: 'Open Sans', 'Helvetica Neue', Arial, sans-serif;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: 3px;
  text-transform: uppercase;
  border-radius: 10px;
  box-shadow: 0 8px 22px rgba(0,0,0,.5);
  white-space: nowrap;
}`.trim();
    clips.push({
      asset: {
        type: 'html',
        html: statusHtml,
        css: statusCss,
        width: 700,
        height: 120,
        background: 'transparent',
      } as ShotstackClip['asset'],
      start: T_STATUS,
      length: exitAt - T_STATUS,
      position: 'topLeft',
      offset: { x: 0.04, y: -0.04 },
      // slideRight (in) — enters from the LEFT, slides right into
      // position. Matches preview's vp-status translateX(-30 → 0).
      transition: { in: 'slideRight', out: 'fade' },
    });
  }

  return clips;
}

export function buildShotstackEdit(input: RenderInput): ShotstackEdit {
  const { photos, tone, aspectRatio, callbackUrl, musicUrl, voiceoverUrl } = input;
  const musicVolume = input.musicVolume ?? 'medium';
  const voiceVolume = input.voiceVolume ?? 'medium';
  if (photos.length === 0) {
    throw new Error('buildShotstackEdit: at least one photo required');
  }

  const slotSec = (SLOT_MS_BY_TONE[tone] ?? SLOT_MS_BY_TONE.cinematic!) / 1000;
  const fadeSec = crossfadeSecondsForTone(tone);
  // Total video duration — slot length per photo, minus fade overlap
  // between adjacent photos. Music + voiceover both extend to this.
  const totalSec = photos.length * slotSec - (photos.length - 1) * fadeSec;

  // Build one clip per photo. Adjacent clips overlap by fadeSec so the
  // crossfade has something to interpolate between (Shotstack treats
  // overlapping clips on the same track as a blend region).
  const clips: ShotstackClip[] = photos.map((src, i) => {
    const patternIdx = PATTERN_ORDER[i % PATTERN_ORDER.length]!;
    const effect = PATTERN_TO_SHOTSTACK_EFFECT[patternIdx];
    // Start of clip i: the previous clip's end minus the crossfade
    // window. First clip starts at 0.
    const start = i === 0 ? 0 : i * slotSec - fadeSec * i;
    return {
      asset: { type: 'image', src },
      start,
      length: slotSec,
      transition: i === 0
        ? { out: 'fade' }                     // first photo: only fade out
        : i === photos.length - 1
          ? { in: 'fade' }                    // last photo: only fade in
          : { in: 'fade', out: 'fade' },       // middle photos: fade in + out
      effect,
      fit: 'crop',
    };
  });

  // Shotstack expects output resolution from a small enum ('sd' | 'hd' |
  // '1080'). 1080 maps to 1920×1080 for 16:9, scaled to the actual
  // aspect ratio for 9:16 and 1:1 outputs. 1080 is the right call for
  // social — it's IG / TikTok / FB's accepted upload quality.
  //
  // Audio tracks. Shotstack composes tracks top-down: the FIRST track
  // in the array is the topmost layer (renders on top of everything
  // below it). For audio that means topmost = loudest by default, so
  // we put voiceover first when present. Music goes below voiceover,
  // ducked so the voice cuts through. Photos / image clips go at the
  // bottom (visual content — track ordering matters less for image
  // composition since clips don't temporally overlap on the same track).
  const tracks: ShotstackTrack[] = [];
  if (voiceoverUrl) {
    const vGain = VOICE_VOLUME_LEVELS[voiceVolume] ?? VOICE_VOLUME_LEVELS.medium!;
    tracks.push({
      clips: [{
        // Voiceover volume from the agent's preference. Volume lives
        // INSIDE the audio asset (Shotstack rejects clip-level
        // `volume`). The narration script is budgeted to fit
        // `totalSec` (see computeNarrationBudget on the frontend) so
        // it should not get truncated by the length cap.
        asset: { type: 'audio', src: voiceoverUrl, volume: vGain },
        start: 0,
        length: totalSec,
      }],
    });
  }
  if (musicUrl) {
    // Pick the right ducking table based on whether voice is present.
    // When voice is in the mix, music ducks so dialogue cuts through;
    // when it's just music, no ducking needed.
    const table = voiceoverUrl ? MUSIC_VOLUME_WITH_VOICE : MUSIC_VOLUME_NO_VOICE;
    const mGain = table[musicVolume] ?? table.medium!;
    tracks.push({
      clips: [{
        // Music volume from the agent's preference. Maps the composer's
        // 3-step slider to Shotstack's linear volume via the tables at
        // the top of this file. Volume lives on the asset (Shotstack
        // schema), not the clip.
        asset: { type: 'audio', src: musicUrl, volume: mGain },
        start: 0,
        length: totalSec,
      }],
    });
  }
  // Stage 2b overlays — composited on top of the photo carousel.
  // Multiple positioned HTML clips: a status pill (anchored top-left)
  // and an info band (anchored bottom). Each gets its own TRACK so
  // Shotstack composites them as independent layers above the photos.
  // (One track per clip is overkill for visual stacking but Shotstack
  // is fine with it — same as how multiple audio clips get their own
  // tracks.)
  //
  // Tracks render top-down (topmost = drawn last = on top), so we
  // insert the overlay tracks BEFORE the photo track to put them
  // above the visuals. Audio tracks (already added above) are sibling
  // — track position doesn't affect audio z-order.
  const overlayClips = buildOverlayClips(input, totalSec);
  for (const c of overlayClips) {
    tracks.push({ clips: [c] });
  }
  tracks.push({ clips });
  const edit: ShotstackEdit = {
    timeline: {
      background: '#000000',
      tracks,
    },
    output: {
      format: 'mp4',
      resolution: '1080',
      aspectRatio,
      fps: 30,
    },
  };
  if (callbackUrl) edit.callback = callbackUrl;
  return edit;
}
