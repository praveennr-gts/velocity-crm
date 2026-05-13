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
- Do not include a title, heading, label, or any meta commentary. The first character of your response is the first character of the narration.
- This script will be read aloud by a TTS voice. Write for the EAR, not the page. Specifically:
  - Don't use "City, ST" formatting (e.g., "Brooklyn, NY"). The comma forces an unnatural pause. Use the city name alone, or rephrase ("Brooklyn", or "in the heart of Brooklyn").
  - Avoid abbreviations the TTS would read letter-by-letter ("sq ft", "BR", "BA"). Spell out: "square feet", "bedrooms", "bathrooms".
  - Prefer natural spoken cadence: short, flowing sentences over comma-heavy lists.`;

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
 * Strip "City, ST" patterns that sound bad through TTS.
 *
 * Real-estate narration often references the listing's location.
 * "Brooklyn, NY" reads fine on paper but the TTS pauses at the comma,
 * which sounds unnatural — people don't pause when saying "Brooklyn New
 * York" out loud. Flatten the pattern: comma + 2-letter state code →
 * empty. Keeps the city, drops the state.
 *
 * Conservative regex — only matches the canonical 2-letter state
 * abbreviation form (caps, word boundary on both sides). Won't touch
 * "Brooklyn, New York" (full state name) or unrelated commas.
 */
function flattenCityStateForTts(text: string): string {
  // Match ", XX" where XX is two capital letters at a word boundary
  // (end of token). Replaces with empty so "Brooklyn, NY!" → "Brooklyn!"
  return text.replace(/,\s*([A-Z]{2})\b/g, '');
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
  //  2. For narration only: flatten "City, ST" patterns to just the
  //     city name so the TTS doesn't insert an awkward pause between
  //     them. Belt-and-suspenders on top of the prompt's instructions —
  //     Claude generally complies but the regex catches edge cases.
  //  3. trimToBudget enforces the char cap if the model drifted over.
  text = stripPreamble(text);
  if (input.kind === 'narration') {
    text = flattenCityStateForTts(text);
  }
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

// ── Compliance lint (Stage 8) ───────────────────────────────────────────────
// Real estate posts are a Fair Housing Act minefield. A caption that
// mentions "great schools" or "perfect family neighborhood" can trigger
// HUD complaints — and brokerages get fined, not the agent. This linter
// is the safety net before the agent hits Publish.
//
// Two modes (same pattern as the generator):
//   • MOCK (no key): regex-based detection across the known violation
//     vocabulary. Catches the obvious phrases, misses subtle stuff.
//   • LIVE (key set): Claude with a Fair-Housing-trained prompt that
//     understands context (e.g., "family room" = OK furniture term;
//     "great for families" = familial-status discrimination).

export interface LintIssue {
  /** The flagged text (verbatim substring of the input). */
  snippet: string;
  /** 'high' = clear FHA violation, 'medium' = risky language,
   *  'low' = stylistic concern (overstatement, vague claim). */
  severity: 'high' | 'medium' | 'low';
  /** Plain-English explanation suitable for showing the agent. */
  reason: string;
  /** Suggested replacement (kept short — a single phrase / sentence). */
  suggestion: string;
  /** Which Fair Housing protected class this hits, when applicable. */
  category?: 'race' | 'color' | 'religion' | 'national-origin' | 'sex' | 'familial-status' | 'disability' | 'style';
}

export interface LintInput {
  text: string;
  kind: 'caption' | 'narration';
}

export interface LintResult {
  issues: LintIssue[];
  mock: boolean;
  inputTokens?: number;
  outputTokens?: number;
}

// ── Mock mode: regex sweep ─────────────────────────────────────────────────
// Covers the canonical HUD examples + the common-sense extensions
// (private schools, walking distance to X). Each pattern has a fixed
// suggestion + severity. Phrases meant to match WORD-BOUNDED to avoid
// false positives ("masters" matches "master suite" — guarded with \b).
const REGEX_RULES: Array<{
  pattern: RegExp;
  severity: LintIssue['severity'];
  category: LintIssue['category'];
  reason: string;
  suggestion: string;
}> = [
  // Familial status — most common violation in real estate copy
  { pattern: /\bperfect\s+(?:for\s+)?famil(?:y|ies)\b/i, severity: 'high', category: 'familial-status',
    reason: '"Perfect for family" violates FHA familial-status protection.',
    suggestion: 'Describe the home, not who should live in it ("spacious living areas, generous bedrooms").' },
  { pattern: /\bgreat\s+(?:for\s+)?(?:kids?|children|famil(?:y|ies))\b/i, severity: 'high', category: 'familial-status',
    reason: '"Great for kids/families" implies preference based on familial status.',
    suggestion: 'Lead with features: "five bedrooms, fenced yard, attached garage."' },
  { pattern: /\bfamily\s+home\b/i, severity: 'medium', category: 'familial-status',
    reason: '"Family home" can be read as preferring families over individuals/couples.',
    suggestion: 'Use "spacious home" or describe the bedroom count directly.' },
  { pattern: /\bideal\s+for\s+(?:retir(?:ees?|ed)|seniors|empty.?nesters)\b/i, severity: 'high', category: 'familial-status',
    reason: 'Targeting by life-stage is familial-status discrimination.',
    suggestion: 'Describe the features that make it suitable ("single-level living, low-maintenance lot").' },
  // National origin / religion / race
  { pattern: /\b(?:christian|catholic|jewish|muslim|hindu)\s+(?:neighborhood|community|area)\b/i, severity: 'high', category: 'religion',
    reason: 'Religious descriptors of neighborhoods violate FHA.',
    suggestion: 'Remove the religious modifier and describe what the area offers (parks, restaurants, transit).' },
  { pattern: /\b(?:exclusive|select|private)\s+(?:neighborhood|community)\b/i, severity: 'medium', category: 'race',
    reason: '"Exclusive neighborhood" historically signals racial steering.',
    suggestion: 'Say what makes it desirable: "gated", "low-traffic", "tree-lined".' },
  // Disability
  { pattern: /\bwalking\s+distance\s+to\b/i, severity: 'medium', category: 'disability',
    reason: '"Walking distance" can exclude buyers with mobility limitations.',
    suggestion: 'Use "minutes from" or give the actual distance ("0.4 miles to subway").' },
  { pattern: /\b(?:no\s+wheelchairs?|able.?bodied)\b/i, severity: 'high', category: 'disability',
    reason: 'Explicit disability exclusion violates FHA.',
    suggestion: 'Remove entirely.' },
  // Steering by schools (especially "good schools" / "private schools")
  { pattern: /\b(?:great|excellent|top.?rated|good)\s+schools?\b/i, severity: 'medium', category: 'familial-status',
    reason: 'School quality is often a proxy for demographic steering — avoid in copy.',
    suggestion: 'If schools matter, name the district neutrally ("served by X school district").' },
  // Vague overstatement (low severity, style concern)
  { pattern: /\bonce.in.a.lifetime\b/i, severity: 'low', category: 'style',
    reason: 'Hyperbole that draws skepticism more than interest.',
    suggestion: 'Lead with a specific fact ("first time on market in 18 years").' },
  { pattern: /\bmust.see\b/i, severity: 'low', category: 'style',
    reason: 'Generic phrase that doesn\'t differentiate the listing.',
    suggestion: 'Show, don\'t tell — describe the one feature that makes it must-see.' },
];

function lintRegex(text: string): LintIssue[] {
  const issues: LintIssue[] = [];
  for (const rule of REGEX_RULES) {
    const m = text.match(rule.pattern);
    if (m) {
      issues.push({
        snippet: m[0],
        severity: rule.severity,
        reason: rule.reason,
        suggestion: rule.suggestion,
        category: rule.category,
      });
    }
  }
  return issues;
}

// ── Live mode: Claude-as-linter ────────────────────────────────────────────
const SYSTEM_PROMPT_LINT = `You are a Fair Housing Act compliance reviewer for real-estate marketing copy. Your job is to find phrases that violate FHA's 7 protected classes (race, color, religion, national origin, sex, familial status, disability) OR that read as discriminatory steering even if technically legal.

Method:
- Read the entire input.
- Identify the smallest exact substring that triggers each concern.
- Be precise: "family room" is fine (a furniture term); "great for families" is not (familial status preference).
- Don't over-flag. Stylistic issues are LOW severity, not HIGH.

For each issue, output an entry with:
- snippet: the exact substring from the input (must be a verbatim match)
- severity: "high" (clear FHA violation), "medium" (risky/steering), or "low" (style)
- category: one of "race", "color", "religion", "national-origin", "sex", "familial-status", "disability", "style"
- reason: one short sentence the agent will read
- suggestion: one short rewrite the agent can use directly

Output FORMAT — and this is strict: respond with a single JSON object, no markdown, no preamble:
{"issues":[{"snippet":"...","severity":"...","category":"...","reason":"...","suggestion":"..."}]}

If the text has no concerns, respond with:
{"issues":[]}

Output ONLY the JSON. No explanations before or after.`;

async function callAnthropicLint(input: LintInput): Promise<LintResult> {
  const userPrompt = `Kind: ${input.kind}\n\nText:\n${input.text}`;
  const res = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY!,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL,
      // Generous cap — issue list could be 5-6 entries on a particularly
      // bad caption. ~80 tokens per issue × 8 max = 640 tokens, round up.
      max_tokens: 800,
      system: SYSTEM_PROMPT_LINT,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Anthropic lint failed: ${res.status} ${errBody.slice(0, 500)}`);
  }
  const data = await res.json() as {
    content: Array<{ type: string; text?: string }>;
    usage?: { input_tokens: number; output_tokens: number };
  };
  let raw = (data.content || [])
    .filter(c => c.type === 'text')
    .map(c => c.text || '')
    .join('')
    .trim();
  // Strip code fences if Claude adds them despite the prompt.
  raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  let parsed: { issues?: LintIssue[] };
  try { parsed = JSON.parse(raw); } catch {
    throw new Error('Anthropic lint returned non-JSON: ' + raw.slice(0, 200));
  }
  const issues = Array.isArray(parsed.issues) ? parsed.issues : [];
  // Normalize + filter to known severities/categories so the frontend
  // doesn't receive surprises from the model.
  const okSeverity = new Set(['high', 'medium', 'low']);
  const cleaned: LintIssue[] = issues
    .filter(i => i && typeof i.snippet === 'string' && okSeverity.has(i.severity))
    .map(i => ({
      snippet: String(i.snippet).slice(0, 200),
      severity: i.severity,
      reason: String(i.reason || '').slice(0, 300),
      suggestion: String(i.suggestion || '').slice(0, 300),
      category: i.category,
    }));
  return {
    issues: cleaned,
    mock: false,
    inputTokens: data.usage?.input_tokens,
    outputTokens: data.usage?.output_tokens,
  };
}

/**
 * Run a Fair Housing compliance lint over a caption or narration.
 * Falls back to a regex sweep when no ANTHROPIC_API_KEY is set so
 * the surface always returns something useful.
 */
export async function lintCopy(input: LintInput): Promise<LintResult> {
  if (!isAnthropicLive()) {
    return { issues: lintRegex(input.text), mock: true };
  }
  return callAnthropicLint(input);
}
