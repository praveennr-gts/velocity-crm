/**
 * Auth routes.
 *
 *   POST /auth/login    email + password → { token, user }
 *
 * Dev mode (no JWT_SECRET / JWT_JWKS_URL): issues a base64url-encoded JSON
 * "token" that the auth middleware accepts without signature verification.
 * NEVER ship this to production.
 *
 * Prod mode (JWT_SECRET set): issues a signed HS256 JWT valid for 7 days.
 *
 * The agents table has no password column — we look up by email and issue a
 * token if the agent exists. Password verification will be added when
 * auth.credentials is fully wired (migration 0011).
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { SignJWT } from 'jose';
import bcrypt from 'bcryptjs';
import { db, schema } from '../db/client.js';
import { env, jwtConfigured } from '../lib/env.js';

const LoginBody = z.object({
  email:    z.string().email(),
  password: z.string().min(1),
});

export async function authRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  f.post('/auth/login', {
    config: { skipAuth: true },
    schema: { body: LoginBody },
  }, async (req, reply) => {
    const { email, password } = req.body;

    // Find agent by email (case-insensitive).
    const rows = await db
      .select()
      .from(schema.agents)
      .where(eq(schema.agents.email, email.toLowerCase().trim()))
      .limit(1);

    if (rows.length === 0) {
      return reply.unauthorized('Invalid email or password');
    }

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const agent = rows[0]!;

    // Verify password against auth.credentials (bcrypt $2b$).
    // If no credential row exists the login is rejected — every agent must
    // have a password set before they can log in.
    const credRows = await db
      .select()
      .from(schema.credentials)
      .where(eq(schema.credentials.agentId, agent.id))
      .limit(1);

    if (credRows.length === 0) {
      return reply.unauthorized('Invalid email or password');
    }

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const cred = credRows[0]!;
    const passwordOk = await bcrypt.compare(password, cred.passwordHash);
    if (!passwordOk) {
      return reply.unauthorized('Invalid email or password');
    }

    // Resolve org to confirm it exists.
    const orgRows = await db
      .select()
      .from(schema.organizations)
      .where(eq(schema.organizations.id, agent.orgId))
      .limit(1);

    if (orgRows.length === 0) {
      return reply.unauthorized('Organisation not found');
    }

    const user = {
      id:    agent.id,
      orgId: agent.orgId,
      name:  agent.name  ?? email,
      email: agent.email ?? email,
      role:  'admin' as const,  // all agents are admin in dev; wire to roles table in prod
    };

    let token: string;

    if (jwtConfigured && env.JWT_SECRET) {
      // Prod-style signed JWT.
      const secret = new TextEncoder().encode(env.JWT_SECRET);
      const signer = new SignJWT({
        [env.JWT_ORG_CLAIM]:   user.orgId,
        name:                  user.name,
        email:                 user.email,
        role:                  user.role,
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)          // JWT_AGENT_CLAIM defaults to 'sub'
        .setAudience(env.JWT_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime('7d');
      if (env.JWT_ISSUER) signer.setIssuer(env.JWT_ISSUER);
      token = await signer.sign(secret);
    } else {
      // Dev-only unsigned token — base64url JSON payload.
      // The auth middleware accepts this when !jwtConfigured.
      token = Buffer.from(
        JSON.stringify({ orgId: user.orgId, agentId: user.id, iat: Math.floor(Date.now() / 1000) }),
      ).toString('base64url');
    }

    return reply.code(200).send({ token, user });
  });
}
