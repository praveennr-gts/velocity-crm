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
}

export function buildShotstackEdit(input: RenderInput): ShotstackEdit {
  const { photos, tone, aspectRatio, callbackUrl, musicUrl, voiceoverUrl } = input;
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
    tracks.push({
      clips: [{
        asset: { type: 'audio', src: voiceoverUrl },
        start: 0,
        length: totalSec,
        // Voiceover plays at full volume. The narration script is
        // budgeted to fit `totalSec` (see computeNarrationBudget on
        // the frontend) so this should not get truncated.
        volume: 1.0,
      }],
    });
  }
  if (musicUrl) {
    tracks.push({
      clips: [{
        asset: { type: 'audio', src: musicUrl },
        start: 0,
        length: totalSec,
        // Volume: -18dB equivalent (~0.13 linear) when there's no
        // voiceover, -24dB equivalent (~0.06) when ducking under
        // voice so dialogue stays intelligible. These are reasonable
        // defaults for "music sits behind the picture"; per-post
        // override could land in a follow-up if agents start asking.
        volume: voiceoverUrl ? 0.06 : 0.13,
      }],
    });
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
