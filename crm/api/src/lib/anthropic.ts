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
- Stay under the character cap given in the user message.
- Output ONLY the caption text itself. No heading, no label, no "Here is the caption:" preamble, no markdown bold lines, no horizontal rule. The first character of your response is the first character of the caption.`;

const SYSTEM_PROMPT_NARRATION = `You are a real-estate voiceover scriptwriter. Write narration scripts that will be spoken aloud over a 30–60 second listing video.

Style:
- Spoken-word cadence. Short sentences. Natural pauses.
- Open with the location or the home's signature feature.
- Walk through 2–3 highlights (bedrooms/baths/sqft, lifestyle moments).
- End with a soft call-to-action.

Rules:
- NEVER use Fair Housing-violating language (no "perfect family", "great schools", etc.).
- NEVER fabricate facts.
- HARD LENGTH CAP. The user message gives a "Maximum characters" budget. Your entire output, including spaces and punctuation, MUST be AT OR UNDER that number. Going over means the narration is cut off mid-sentence when the video loops — that is a failure. Count characters as you write. If you are approaching the cap, end with the call-to-action immediately. Do not include any preamble like "Here is the script:" — output ONLY the narration text itself.
- No hashtags. No emoji. This is spoken aloud.
- Do not include a title, heading, label, or any meta commentary. The first character of your response is the first character of the narration.`;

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

/**
 * Strip any preamble / heading Claude adds before the actual content.
 * Even with explicit "output ONLY the narration" instructions, the
 * model sometimes prefixes things like:
 *   **VOICEOVER SCRIPT – 777 Madison Ave, 42F**
 *   ---
 *   <actual narration>
 * or "Here is the script:" plain-text prefaces. This walks any leading
 * markdown-bold lines, horizontal rules, "VOICEOVER SCRIPT" / "Script:"
 * style headings, and "Here is..." preambles, then returns the rest.
 *
 * Conservative: only strips what's clearly metadata. If the first line
 * doesn't match a known preamble pattern, returns the text unchanged.
 */
function stripPreamble(text: string): string {
  const PREAMBLE_PATTERNS = [
    /^\*\*[^*\n]+\*\*\s*$/i,             // **bold heading**
    /^#{1,6}\s+.+$/,                       // # markdown heading
    /^-{3,}\s*$/,                          // --- horizontal rule
    /^={3,}\s*$/,                          // === underline
    /^voiceover\s+script[:\s\-–—].*$/i,    // VOICEOVER SCRIPT - ...
    /^narration(\s+script)?[:\s\-–—].*$/i, // NARRATION: ...
    /^script[:\s\-–—].*$/i,                // SCRIPT: ...
    /^here(\s+is|'s)\s+(the\s+|your\s+).*[:.]?\s*$/i, // "Here is the script:"
    /^\s*$/,                               // blank line
  ];
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (!PREAMBLE_PATTERNS.some(p => p.test(line))) break;
    i++;
  }
  return lines.slice(i).join('\n').trim();
}

/**
 * Hard truncate that prefers a sentence boundary near the cap. Used as
 * a belt-and-suspenders after the prompt's HARD LENGTH CAP rule — if
 * Claude still drifts over (it sometimes does on luxury tone, long
 * descriptions), we trim to the last sentence-end inside the budget.
 * Falls back to a word boundary, then a hard char chop, so we never
 * return text longer than maxChars regardless of input shape.
 */
function trimToBudget(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  // Prefer the last sentence-ending punctuation we can find.
  const lastSentence = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
    slice.lastIndexOf('.\n'),
    slice.lastIndexOf('!\n'),
    slice.lastIndexOf('?\n'),
  );
  if (lastSentence > maxChars * 0.6) {
    // +1 to include the punctuation itself.
    return slice.slice(0, lastSentence + 1).trim();
  }
  // Fall back to last word boundary.
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace > maxChars * 0.6) return slice.slice(0, lastSpace).trim();
  return slice.trim();
}

// ── Live mode (Anthropic Messages API) ──────────────────────────────────────
async function callAnthropic(input: GenerateInput): Promise<GenerateResult> {
  const systemPrompt = input.kind === 'caption' ? SYSTEM_PROMPT_CAPTION : SYSTEM_PROMPT_NARRATION;
  const userPrompt = buildUserPrompt(input);

  // Bound max_tokens to the actual budget. Claude was given a 1024-token
  // ceiling regardless of the maxChars budget, so on long descriptions
  // it would happily generate a 700-char narration when the budget was
  // 340. ~3.5 chars/token is the standard estimate for English; we add
  // a 30% buffer to account for short words + punctuation but still
  // cap server-side via trimToBudget. The math:
  //   maxChars=340  → ~97 tokens × 1.3 ≈ 126 tokens
  //   maxChars=600  → ~171 tokens × 1.3 ≈ 222 tokens
  // Tokens we don't budget for are tokens that get clipped — Claude
  // stops cleanly at max_tokens, so the worst case is a slightly short
  // narration, not an overage.
  const estimatedTokens = Math.ceil(input.maxChars / 3.5);
  const maxTokens = Math.max(80, Math.ceil(estimatedTokens * 1.3));

  const res = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY!,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL,
      max_tokens: maxTokens,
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
  let text = (data.content || [])
    .filter(c => c.type === 'text')
    .map(c => c.text || '')
    .join('')
    .trim();
  if (!text) throw new Error('Anthropic returned empty content');

  // Safety nets — applied in order:
  //  1. stripPreamble drops markdown headings, "VOICEOVER SCRIPT — ..."
  //     prefixes, "Here is the script:" preambles that Claude sometimes
  //     adds despite the prompt explicitly forbidding them.
  //  2. trimToBudget enforces the char cap if the model drifted over.
  text = stripPreamble(text);
  text = trimToBudget(text, input.maxChars);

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
