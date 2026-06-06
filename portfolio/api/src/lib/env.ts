/**
 * Environment configuration. Validated once at boot — fail fast if anything
 * is missing or malformed. Mirrors crm/api/src/lib/env.ts.
 */
import { z } from 'zod';

const EnvSchema = z.object({
  AFFINITY_DATABASE_URL: z.string().url().or(z.string().startsWith('postgres://')),
  PORT: z.coerce.number().int().positive().default(3001),
  LOG_LEVEL: z.enum(['trace','debug','info','warn','error','fatal']).default('info'),
  CORS_ORIGINS: z.string().default('*'),

  // SendGrid (Phase 6). Optional until the alert pipeline is wired.
  SENDGRID_API_KEY: z.string().optional().or(z.literal('')),
  SENDGRID_FROM_EMAIL: z.string().email().optional().or(z.literal('')),

  // CRM bridge — two separate service bases because contacts (.NET) and
  // activities (Fastify) run on different ports.
  // .NET API handles contacts: POST/GET /api/contacts
  CRM_DOTNET_BASE:  z.string().url().default('http://localhost:5100'),
  // Fastify API handles activities: POST/GET /activities (no /api prefix — nginx strips it)
  CRM_FASTIFY_BASE: z.string().url().default('http://localhost:3000'),
  // Dev-mode org/agent headers. In production replaced by service-to-service token.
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
