/**
 * Environment configuration. Validated once at boot — fail fast if anything
 * is missing or malformed. Mirrors crm/api/src/lib/env.ts.
 */
import { z } from 'zod';

const EnvSchema = z.object({
  PORTFOLIO_DATABASE_URL: z.string().url().or(z.string().startsWith('postgres://')),
  PORT: z.coerce.number().int().positive().default(3001),
  LOG_LEVEL: z.enum(['trace','debug','info','warn','error','fatal']).default('info'),
  CORS_ORIGINS: z.string().default('*'),

  // SendGrid (Phase 6). Optional until the alert pipeline is wired.
  SENDGRID_API_KEY: z.string().optional().or(z.literal('')),
  SENDGRID_FROM_EMAIL: z.string().email().optional().or(z.literal('')),

  // CRM API bridge. The Portfolio API calls the CRM API on visitor
  // registration to create / dedup the lead-capture contact. Default
  // assumes both containers run on the same Docker host network.
  CRM_API_BASE: z.string().url().default('http://host.docker.internal:3000'),
  // Dev-mode org/agent id used in the bridge headers. In production this
  // becomes a real service-to-service token. Both default to the seeds in
  // crm/api/src/lib/demo-clone.ts so a fresh local install works.
  CRM_DEV_ORG_ID:   z.string().default('00000000-0000-0000-0000-000000000001'),
  CRM_DEV_AGENT_ID: z.string().default('00000000-0000-0000-0000-000000000002'),

  // Mode switch. 'development' = header-based dev auth (X-Portfolio-* headers).
  // 'production' = real session/JWT validation (TBD in Phase 3 final).
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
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

/** True when we should accept the dev-mode auth headers. Off in production. */
export const devAuthEnabled = env.NODE_ENV !== 'production';
