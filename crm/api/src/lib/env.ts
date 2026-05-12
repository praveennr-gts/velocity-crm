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
  JWT_ISSUER: z.string().optional().or(z.literal('')),
  JWT_AUDIENCE: z.string().default('velocity-crm'),
  JWT_ORG_CLAIM: z.string().default('org'),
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

/** True when JWT validation is configured. False in dev-mode (header auth). */
export const jwtConfigured = !!env.JWT_JWKS_URL;
