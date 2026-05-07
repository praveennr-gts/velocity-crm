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
