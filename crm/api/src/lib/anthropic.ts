/**
 * Anthropic Claude client for caption + narration generation.
 *
 * Stage 7 of the Social Marketing rollout. Replaces the deterministic
 * caption/narration templates in crm/js/social-marketing.jsx with real
 * LLM-generated copy tailored to the listing's actual data.
 *
 * Two operating modes (same shape as Shotstack + Azure Speech):
 *   • MOCK MODE (no ANTHROPIC_API_KEY)
 *     Returns a templated string built from the listing data. Identical
 *     to the current frontend fallback — so the system stays functional
 *     without an API key.
 *   • LIVE MODE (key set)
 *     POSTs to Anthropic's Messages API with a real-estate-tuned
 *     system prompt + the listing data as user input. Returns the
 *     model's generated text.
 *
 * Cost at production scale (100 agents × 5 posts/week × 4 weeks ≈ 2000
 * generations/month):
 *   - Caption: ~200 input + 100 output tokens ≈ $0.002 per call
 *     → 2000 × $0.002 = $4/month
 *   - Narration: ~250 input + 150 output tokens ≈ $0.003 per call
 *     → 2000 × $0.003 = $6/month
 *   Total: ~$10/month. Free trial credits cover months of dev usage.
 *
 * Security: ANTHROPIC_API_KEY is only ever read from env on the server.
 * Never exposed to the frontend. Never logged. Treat as a secret of
 * the same sensitivity as DATABASE_URL.
 */
import { env } from './env.js';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

export interface GenerateInput {
  /** A short kind label used for telemetry / audit log. */
  kind: 'caption' | 'narration';
  /** Listing facts the model uses to generate the text. */
  listing: {
    addr: string;
    city: string | null;
    state?: string | null;
    price: number;
    beds: number | null;
    baths: number | null;
    sqft: number | null;
    type: string;
    status: string;
    description?: string | null;
  };
  /** Tone / pace of the post — influences narration length + voice. */
  tone: 'energetic' | 'cinematic' | 'luxury';
  /** Hard maximum on output length in characters. */
  maxChars: number;
  /** Optional agent's "voice" notes for personality tuning. */
  agentVoiceNotes?: string;
}

export interface GenerateResult {
  text: string;
  /** True when generation came from the template fallback (no API key). */
  mock: boolean;
  /** Input token count (live mode only). */
  inputTokens?: number;
  /** Output token count (live mode only). */
  outputTokens?: number;
}

export function isAnthropicLive(): boolean {
  return !!env.ANTHROPIC_API_KEY;
}

// ── Templated fallback (mock mode) ──────────────────────────────────────────
// Mirrors the existing deterministic caption shape from the demo seed
// so behavior without a key matches what the agent has been seeing.
function templateCaption(input: GenerateInput): string {
  const { listing, tone } = input;
  const fmt = (n: number) => n >= 1_000_000
    ? `$${(n / 1_000_000).toFixed(n % 1_000_000 ? 2 : 1)}M`
    : n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`;
  const headlineByTone = {
    energetic: 'Just listed —',
    cinematic: 'Now showing.',
    luxury:    'Presenting.',
  }[tone];
  const stats = [
    listing.beds ? `${listing.beds}BR` : null,
    listing.baths ? `${listing.baths}BA` : null,
    listing.sqft ? `${listing.sqft.toLocaleString()} sq ft` : null,
  ].filter(Boolean).join(' / ');
  return [
    `${headlineByTone} ${listing.addr}`,
    `${stats} · ${fmt(listing.price)}`,
    listing.city ? `${listing.city}.` : '',
    'DM for a private tour.',
    '#JustListed #RealEstate #NYCHomes',
  ].filter(Boolean).join('\n');
}

function templateNarration(input: GenerateInput): string {
  const { listing } = input;
  const stats = [
    listing.beds ? `${listing.beds} bedrooms` : null,
    listing.baths ? `${listing.baths} bathrooms` : null,
    listing.sqft ? `${listing.sqft.toLocaleString()} square feet` : null,
  ].filter(Boolean).join(', ');
  return `Welcome to ${listing.addr}. This ${listing.type.toLowerCase()} features ${stats}. Schedule a private tour today.`;
}

// ── Prompts ─────────────────────────────────────────────────────────────────
const SYSTEM_PROMPT_CAPTION = `You are a real-estate social media copywriter who writes captions for Instagram, Facebook, and TikTok posts about residential listings.

Style:
- Punchy, scannable. 2–4 short lines max.
- Lead with the property's most compelling fact (price drop, just listed, location, unique feature).
- Use line breaks for rhythm, not paragraphs.
- One clear call-to-action at the end ("DM for a tour", "Link in bio", etc.).
- End with 3–5 relevant hashtags on their own line.

Rules:
- NEVER use Fair Housing-violating language: avoid "perfect family home", "great for kids", "exclusive neighborhood", religious or ethnic descriptors, "safe area", "walking distance to schools", etc.
- NEVER fabricate facts. Only use the listing data provided.
- Keep emoji sparing — 0 to 2 max, only when they meaningfully add personality.
- Stay under the character cap given in the user message.`;

const SYSTEM_PROMPT_NARRATION = `You are a real-estate voiceover scriptwriter. Write narration scripts that will be spoken aloud over a 30–60 second listing video.

Style:
- Spoken-word cadence. Short sentences. Natural pauses.
- Open with the location or the home's signature feature.
- Walk through 2–3 highlights (bedrooms/baths/sqft, lifestyle moments).
- End with a soft call-to-action.

Rules:
- NEVER use Fair Housing-violating language (no "perfect family", "great schools", etc.).
- NEVER fabricate facts.
- Length must fit the character budget given in the user message — going over means the narration gets cut off mid-sentence when the video loops.
- No hashtags. No emoji. This is spoken aloud.`;

function buildUserPrompt(input: GenerateInput): string {
  const { listing, tone, maxChars, agentVoiceNotes } = input;
  const lines = [
    `Tone: ${tone}`,
    `Maximum characters: ${maxChars}`,
    `Property:`,
    `  Address: ${listing.addr}${listing.city ? `, ${listing.city}` : ''}${listing.state ? `, ${listing.state}` : ''}`,
    `  Type: ${listing.type}`,
    `  Status: ${listing.status}`,
    `  Price: $${listing.price.toLocaleString()}`,
    listing.beds ? `  Bedrooms: ${listing.beds}` : null,
    listing.baths ? `  Bathrooms: ${listing.baths}` : null,
    listing.sqft ? `  Square feet: ${listing.sqft.toLocaleString()}` : null,
    listing.description ? `  Description: ${listing.description}` : null,
  ].filter(Boolean).join('\n');
  return agentVoiceNotes
    ? `${lines}\n\nAgent voice notes: ${agentVoiceNotes}`
    : lines;
}

// ── Live mode (Anthropic Messages API) ──────────────────────────────────────
async function callAnthropic(input: GenerateInput): Promise<GenerateResult> {
  const systemPrompt = input.kind === 'caption' ? SYSTEM_PROMPT_CAPTION : SYSTEM_PROMPT_NARRATION;
  const userPrompt = buildUserPrompt(input);

  const res = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY!,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Anthropic API failed: ${res.status} ${errBody.slice(0, 500)}`);
  }

  const data = await res.json() as {
    content: Array<{ type: string; text?: string }>;
    usage?: { input_tokens: number; output_tokens: number };
  };
  const text = (data.content || [])
    .filter(c => c.type === 'text')
    .map(c => c.text || '')
    .join('')
    .trim();
  if (!text) throw new Error('Anthropic returned empty content');

  return {
    text,
    mock: false,
    inputTokens: data.usage?.input_tokens,
    outputTokens: data.usage?.output_tokens,
  };
}

/**
 * Generate a caption or narration. Mock-falls-back to a template
 * when no ANTHROPIC_API_KEY is set so the route never breaks.
 */
export async function generateCopy(input: GenerateInput): Promise<GenerateResult> {
  if (!isAnthropicLive()) {
    const text = input.kind === 'caption'
      ? templateCaption(input)
      : templateNarration(input);
    return { text, mock: true };
  }
  return callAnthropic(input);
}
