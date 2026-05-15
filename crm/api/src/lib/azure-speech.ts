/**
 * Azure AI Speech (TTS) client.
 *
 * Converts a narration script into an MP3 audio file via Azure's
 * Cognitive Services Speech REST API. Used by Stage 3 of the Social
 * Marketing rollout to generate voiceover audio that gets muxed into
 * the Shotstack render.
 *
 * Why Azure (vs. ElevenLabs):
 *   - Free F0 tier: 500K chars/month standard OR 5 hours/month neural
 *   - At 100-agent × 5 posts/week scale ≈ 400K chars/month — fits free tier
 *   - Neural voices are competitive in quality with ElevenLabs for our use case
 *   - No per-character billing surprises in dev
 *
 * Two operating modes (parallel to shotstack.ts):
 *   • MOCK MODE (no AZURE_SPEECH_KEY)
 *     Returns a synthetic audio URL after a short delay. Caller can
 *     proceed without paid credentials; the rest of the pipeline (URL
 *     stored on the post, played in preview, muxed into video) behaves
 *     identically.
 *   • LIVE MODE (key + region set)
 *     POSTs SSML to Azure's REST endpoint, receives audio bytes,
 *     uploads them to object storage, returns the public URL.
 *
 * Storage: in v1, mock mode returns a hardcoded sample URL. Live mode
 * needs object storage (S3 / GCS / Azure Blob) to host the rendered
 * MP3 so the frontend can play it and Shotstack can fetch it for the
 * video mux. The upload step is a follow-up commit — for now, live
 * mode persists audio bytes as a base64 data URL on the post row,
 * which works for any reasonable narration length (<280 chars × ~12.5
 * chars/sec → ~22s audio → ~350KB MP3 → ~470KB base64 — well under
 * Postgres TEXT column practical limits).
 */
import { env } from './env.js';

export interface VoiceSynthesisResult {
  /** Audio URL — a public URL in live mode, a data: URL in mock mode v1. */
  audioUrl: string;
  /** Approximate length of the rendered audio in milliseconds. */
  durationMs: number;
  /** True if the synthesis was a mock (no Azure call). */
  mock: boolean;
}

export interface VoiceSynthesisInput {
  /** Narration text to speak. */
  text: string;
  /**
   * Voice preset id. Maps to an Azure Cognitive Services neural voice
   * via VOICE_PRESETS below. Falls back to en-US-JennyNeural if no
   * match. Names match the preset keys in
   * crm/js/social-marketing.jsx VOICE_PRESETS so the frontend can
   * pass through the same identifier.
   */
  voice: string;
  /** Speech rate. Default 'medium'. Maps to SSML <prosody rate="..."/>. */
  rate?: 'slow' | 'medium' | 'fast';
}

// Voice preset → Azure neural voice mapping.
// (The full Azure catalog has ~400+ voices; this list is the curated
// subset that matches the voice options exposed to agents in the
// composer. Keep in sync with VOICE_PRESETS in social-marketing.jsx.)
// 10-voice curated set, 5 female + 5 male. Keep in sync with
// VOICE_PRESETS in crm/js/social-marketing.jsx. British voices
// (Sonia, Ryan) use en-GB-* locale; everything else is en-US-*.
const VOICE_PRESETS: Record<string, string> = {
  // Female (7) — covers professional, casual, refined, warm, mature
  // authority, broadcast-bright, and British.
  aria:     'en-US-AriaNeural',         // friendly, professional
  ava:      'en-US-AvaNeural',          // casual, younger
  cora:     'en-US-CoraNeural',         // mature, warm authority — luxury agent persona
  emma:     'en-US-EmmaNeural',         // refined, mature
  jenny:    'en-US-JennyNeural',        // warm, gentle
  michelle: 'en-US-MichelleNeural',     // bright, broadcast — news anchor energy
  sonia:    'en-GB-SoniaNeural',        // British, polished
  // Male (7) — covers deep, warm, casual, mature gravitas, young
  // energetic, British, and upbeat-friendly.
  andrew:   'en-US-AndrewNeural',       // deep, conversational
  brian:    'en-US-BrianNeural',        // warm, professional
  davis:    'en-US-DavisNeural',        // mature, casual
  eric:     'en-US-EricNeural',         // mature gravitas — serious luxury
  jason:    'en-US-JasonNeural',        // young, casual energy — first-time-buyer posts
  ryan:     'en-GB-RyanNeural',         // British, calm
  tony:     'en-US-TonyNeural',         // friendly, upbeat
  // Legacy aliases — kept so old saved posts referencing the
  // older shortlist still resolve to a sensible voice. Remove
  // after a migration window.
  amber:   'en-US-AriaNeural',
  guy:     'en-US-AndrewNeural',
  brandon: 'en-US-DavisNeural',
};
const DEFAULT_VOICE = 'en-US-JennyNeural';

export function isAzureSpeechLive(): boolean {
  return !!env.AZURE_SPEECH_KEY && !!env.AZURE_SPEECH_REGION;
}

/**
 * Build the SSML wrapper for Azure TTS. Azure accepts plain text but
 * SSML gives us speech-rate control + sub-segment timing without
 * separate API calls.
 */
function buildSsml(text: string, voiceName: string, rate: 'slow' | 'medium' | 'fast'): string {
  // Escape XML special characters so a stray < or & in the narration
  // doesn't break the SSML parse.
  const esc = (s: string) => s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
  return [
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">',
    `  <voice name="${voiceName}">`,
    `    <prosody rate="${rate}">${esc(text)}</prosody>`,
    '  </voice>',
    '</speak>',
  ].join('\n');
}

// Rough speaking rate (chars/sec) for duration estimation. Azure's
// neural voices are slightly slower than the browser SpeechSynthesis
// rate the composer assumes for narration budget; ~12.5 chars/sec is
// the conservative middle.
const CHARS_PER_SEC = 12.5;

/**
 * Pre-process text for natural-sounding TTS. Currently:
 *   - Flatten "City, ST" patterns (e.g., "Brooklyn, NY") to just the
 *     city. The comma + state-abbrev forces an unnatural pause and
 *     causes the TTS to spell out two-letter state codes letter by
 *     letter ("N-Y"), neither of which is how a human would say it.
 *
 * Applied to ALL synthesize calls — Claude-generated narration,
 * template-generated narration, agent-typed narration. Cheap and
 * universal cleanup so no source of script can produce that
 * pause-then-letter-spell pattern.
 */
function preprocessForTts(text: string): string {
  return text.replace(/,\s*([A-Z]{2})\b/g, '');
}

export async function synthesizeVoice(input: VoiceSynthesisInput): Promise<VoiceSynthesisResult> {
  const { voice, rate = 'medium' } = input;
  const text = preprocessForTts(input.text || '');
  if (!text || !text.trim()) {
    throw new Error('synthesizeVoice: text is required');
  }
  const voiceName = VOICE_PRESETS[voice] ?? DEFAULT_VOICE;
  const estimatedDurationMs = Math.round((text.length / CHARS_PER_SEC) * 1000);

  if (!isAzureSpeechLive()) {
    // Mock mode — return a placeholder URL after a tiny delay.
    // We use a publicly-hosted silent MP3 so the frontend's <audio>
    // element doesn't 404 when it tries to play. In live mode this
    // will be a real audio URL (data: in v1, object-storage in v2).
    await new Promise(r => setTimeout(r, 250));
    return {
      audioUrl: 'data:audio/mp3;base64,SUQzAwAAAAAAFlRJVDIAAAAMAAAATW9jayBhdWRpbw==',
      durationMs: estimatedDurationMs,
      mock: true,
    };
  }

  // Live mode — actually call Azure TTS.
  const ssml = buildSsml(text, voiceName, rate);
  const url = `https://${env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': env.AZURE_SPEECH_KEY!,
      'Content-Type': 'application/ssml+xml',
      // Azure supports many audio formats. audio-24khz-48kbitrate-mono-mp3
      // is a reasonable default (small files, good quality for voice).
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'velocity-crm-api',
    },
    body: ssml,
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Azure TTS failed: ${res.status} ${errBody.slice(0, 500)}`);
  }
  const audioBytes = new Uint8Array(await res.arrayBuffer());

  // Phase 1 storage: data URL on the post row. Fine for short narration
  // (~280 char limit → < 500KB base64). Phase 2 moves this to S3 with
  // a signed URL when total audio assets grow.
  // Use chunked encoding to avoid stack issues with large buffers (per
  // typical Node.js Buffer.from-string limits, fine for our sizes).
  const base64 = Buffer.from(audioBytes).toString('base64');
  return {
    audioUrl: `data:audio/mp3;base64,${base64}`,
    durationMs: estimatedDurationMs,
    mock: false,
  };
}
