/**
 * Environment configuration. Validated once at boot — fail fast if anything
 * is missing or malformed so the container never silently runs with bad
 * config in production.
 */
import { z } from 'zod';

const EnvSchema = z.object({
  DATABASE_URL: z.string().url().or(z.string().startsWith('postgres://')),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['trace','debug','info','warn','error','fatal']).default('info'),
  CORS_ORIGINS: z.string().default('*'),
  JWT_JWKS_URL: z.string().url().optional().or(z.literal('')),
  JWT_SECRET: z.string().optional().or(z.literal('')),
  JWT_ISSUER: z.string().optional().or(z.literal('')),
  JWT_AUDIENCE: z.string().default('velocity-crm'),
  JWT_ORG_CLAIM: z.string().default('org_id'),
  JWT_AGENT_CLAIM: z.string().default('sub'),

  // Portfolio service connection. The CRM API opens a dedicated LISTEN
  // connection to the Portfolio DB so it can receive pg_notify events
  // (chat messages, status changes) and push them to connected agents
  // via SSE. Optional — when unset, real-time agent notifications are
  // disabled and the CRM falls back to refresh-to-see behavior.
  PORTFOLIO_DATABASE_URL: z.string().optional().or(z.literal('')),

  // Listings service connection. Read-only Postgres URL pointing at the
  // velocity_listings database (or, in production, the MLS-mirror DB owned
  // by another team). The CRM API exposes /listings backed by this. When
  // unset, /listings returns 503 and the frontend falls back to an empty
  // catalog with a console warning — the rest of the CRM still works.
  // See listings/README.md for setup.
  LISTINGS_DATABASE_URL: z.string().optional().or(z.literal('')),

  // Shotstack video rendering API key. Used by Stage 2 of the Social
  // Marketing rollout to render a social_post into an actual MP4. When
  // unset, the render route runs in MOCK mode — completes after a fake
  // delay and returns a placeholder video URL, so the full save → render
  // → poll → display pipeline can be exercised without paid API access.
  // Drop in the real key (shotstack.io → developer dashboard) when ready
  // for production rendering.
  SHOTSTACK_API_KEY: z.string().optional().or(z.literal('')),
  // Public URL of this CRM API, used as the Shotstack webhook callback
  // (Shotstack posts back when a render completes). When unset, mock
  // mode short-circuits the callback in-process. In production this
  // is something like https://api.velocity-crm.com.
  CRM_API_PUBLIC_URL: z.string().optional().or(z.literal('')),
  // Shotstack environment selector. 'stage' is the free dev sandbox;
  // 'v1' is the paid production endpoint. Default to stage so dev
  // accounts don't accidentally burn paid credits.
  SHOTSTACK_ENV: z.enum(['stage', 'v1']).default('stage'),

  // Azure AI Speech (TTS) — used by Stage 3 to render the narration
  // script into voiceover audio. Free F0 tier covers 500K chars/month
  // standard or 5 hours/month neural — more than enough for v1
  // (a 100-agent deployment at 5 posts/week ≈ 400K chars/month).
  // When unset, the synthesize-voice route runs in MOCK mode (returns
  // a placeholder silent-audio URL so the rest of the pipeline can
  // exercise the full flow).
  AZURE_SPEECH_KEY: z.string().optional().or(z.literal('')),
  // Azure region the Speech resource is deployed in (e.g., 'eastus',
  // 'westus2'). Required when AZURE_SPEECH_KEY is set — the REST
  // endpoint URL is region-specific:
  //   https://<region>.tts.speech.microsoft.com/cognitiveservices/v1
  AZURE_SPEECH_REGION: z.string().optional().or(z.literal('')),

  // Anthropic Claude — used by Stage 7 to generate real-LLM captions
  // and narration scripts from listing data. Replaces the deterministic
  // templates that the demo seed has been using. When unset, the
  // generation routes fall back to template-based output (current
  // behavior) so the system stays functional without an API key.
  // Get a key at console.anthropic.com → API Keys. Never commit; only
  // set as an env var on the API container.
  ANTHROPIC_API_KEY: z.string().optional().or(z.literal('')),
  // Model selector. claude-sonnet-4-5 is the current best-balance
  // option for our caption/narration shape (concise output, real-estate
  // knowledge, fast). Override per-environment when Anthropic releases
  // newer models. Cost: ~$0.003 per 1k input tokens, $0.015 per 1k
  // output tokens — caption generation ≈ 200 input + 100 output tokens
  // ≈ $0.002 per generation.
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-4-5'),

  // Legacy ElasticSearch — contacts index. Reads come from here (749K existing
  // contacts). Writes dual-post to Postgres + ES so new contacts appear in both.
  // When unset, /contacts falls back to Postgres-only mode.
  ES_URL:             z.string().default('http://172.18.1.63:9200'),
  ES_CONTACTS_INDEX:  z.string().default('development-crm-contacts'),
});

export type Env = z.infer<typeof EnvSchema>;

export const env: Env = (() => {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Invalid environment configuration:');
    console.error(parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
})();

/** True when JWT validation is configured (JWKS or symmetric secret). */
export const jwtConfigured = !!(env.JWT_JWKS_URL || env.JWT_SECRET);
