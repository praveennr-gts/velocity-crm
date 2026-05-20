/**
 * portfolio_users routes (visitor identities).
 *
 *   GET    /users/me              Current visitor's profile (visitor auth required)
 *   PATCH  /users/me              Update name / phone / preferences
 *   POST   /users/register        Create new visitor account on a site
 *
 * Notes for the dev team reviewing:
 *   • Password hashing is a TODO. The schema has `password_hash` but registration
 *     today stores the password hash as plaintext-prefix marker so the dev-mode
 *     flow works end-to-end. Replace with bcrypt or argon2id before production.
 *     Marked with TODO(auth) below.
 *   • Email verification flow (verify_token, /verify endpoint) is also a TODO.
 *   • OAuth (Google/Facebook/Apple) login endpoints come in a follow-up phase.
 *
 * The routes here cover what the website simulation needs to demonstrate the
 * visitor round-trip in development.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireVisitor } from '../lib/auth.js';
import { ensureCrmContactForVisitor } from '../lib/crm-bridge.js';

const LoginBody = z.object({
  sourceSiteId: z.string().uuid(),
  email:        z.string().email().max(255),
  password:     z.string().min(1).max(200),
});

const RegisterBody = z.object({
  sourceSiteId:  z.string().uuid(),
  email:         z.string().email().max(255),
  password:      z.string().min(8).max(200),
  name:          z.string().max(255).optional(),
  phone:         z.string().max(40).optional(),
  optInMarketing: z.boolean().optional(),
  optInAlerts:    z.boolean().optional(),
});

const UpdateMeBody = z.object({
  name:           z.string().max(255).nullish(),
  phone:          z.string().max(40).nullish(),
  preferences:    z.record(z.any()).optional(),
  optInMarketing: z.boolean().optional(),
  optInAlerts:    z.boolean().optional(),
});

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// TODO(auth): replace with bcrypt or argon2id. The current implementation
// stores a marker that's compatible with the dev-mode auth flow only. DO NOT
// ship to production without swapping this for a real KDF.
function hashPasswordDevOnly(password: string): string {
  return 'plain:' + Buffer.from(password).toString('base64');
}

export async function usersRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── GET /users/me — current visitor's profile ─────────────────────
  f.get('/users/me', async (req, reply) => {
    requireVisitor(req, reply);
    const rows = await db.select().from(schema.portfolioUsers).where(and(
      eq(schema.portfolioUsers.id, req.actor.userId),
      isNull(schema.portfolioUsers.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('User not found');
    // Strip sensitive fields before returning.
    const { passwordHash, emailVerifyToken, passwordResetToken, ...safe } = rows[0]!;
    return safe;
  });

  // ─── PATCH /users/me — update profile ──────────────────────────────
  f.patch('/users/me', { schema: { body: UpdateMeBody } }, async (req, reply) => {
    requireVisitor(req, reply);
    const [updated] = await db.update(schema.portfolioUsers)
      .set({ ...req.body, updatedAt: new Date() })
      .where(eq(schema.portfolioUsers.id, req.actor.userId))
      .returning();
    if (!updated) return reply.notFound('User not found');
    const { passwordHash, emailVerifyToken, passwordResetToken, ...safe } = updated;
    return safe;
  });

  // ─── POST /users/login — sign-in for returning visitors ───────────
  // Public route. Verifies the password against password_hash and returns
  // the user + their primary account. The website's portfolio-client.js
  // stores the returned user.id in localStorage and uses it as the
  // X-Portfolio-User-Id header for subsequent calls.
  // TODO(auth): once hashPasswordDevOnly is replaced with bcrypt/argon2,
  // update the comparison below to use the matching verify function.
  f.post('/users/login', { schema: { body: LoginBody } }, async (req, reply) => {
    const body = req.body;
    const emailNorm = normalizeEmail(body.email);
    const rows = await db.select().from(schema.portfolioUsers).where(and(
      eq(schema.portfolioUsers.sourceSiteId, body.sourceSiteId),
      eq(schema.portfolioUsers.emailNormalized, emailNorm),
      isNull(schema.portfolioUsers.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.unauthorized('Invalid email or password');
    const user = rows[0]!;
    if (user.passwordHash !== hashPasswordDevOnly(body.password)) {
      return reply.unauthorized('Invalid email or password');
    }
    // Locate primary account for this user.
    const accts = await db.select().from(schema.portfolioAccounts).where(and(
      eq(schema.portfolioAccounts.primaryUserId, user.id),
      isNull(schema.portfolioAccounts.deletedAt),
    )).limit(1);

    // ── Lead capture: ensure this visitor has a CRM contact ───────────
    // Covers historical visitors who registered before the bridge was
    // wired into /users/register (and so never got a CRM contact).
    // ensureCrmContactForVisitor is idempotent: dedup-by-email hit just
    // logs a fresh 'Registered' activity, no duplicate contact is created.
    // Look up the site's displayName for the activity subject. Same
    // best-effort semantics as registration — CRM hiccup must not break
    // login. Fire-and-forget so the response doesn't wait on the bridge.
    void (async () => {
      try {
        const site = await db.select({ displayName: schema.portfolioSites.displayName })
          .from(schema.portfolioSites)
          .where(eq(schema.portfolioSites.id, body.sourceSiteId))
          .limit(1);
        await ensureCrmContactForVisitor({
          name:            user.name,
          email:           user.email,
          phone:           user.phone,
          siteDisplayName: site[0]?.displayName ?? null,
        });
      } catch (err) {
        req.log.warn({ err }, '[users/login] CRM bridge backfill failed');
      }
    })();

    const { passwordHash, emailVerifyToken, passwordResetToken, ...safe } = user;
    return { user: safe, account: accts[0] ?? null };
  });

  // ─── POST /users/register — create new visitor account ─────────────
  // Public route (no auth). Returns the new user's id so the caller can
  // then sign them in (or in dev, immediately attach via X-Portfolio-User-Id).
  f.post('/users/register', { schema: { body: RegisterBody } }, async (req, reply) => {
    const body = req.body;
    const emailNorm = normalizeEmail(body.email);

    // Verify the source site exists. Pull displayName too — the bridge
    // uses it in the activity subject ("Registered on Affinity Real Estate").
    const site = await db.select({
      id:          schema.portfolioSites.id,
      displayName: schema.portfolioSites.displayName,
    })
      .from(schema.portfolioSites)
      .where(eq(schema.portfolioSites.id, body.sourceSiteId))
      .limit(1);
    if (site.length === 0) return reply.badRequest('source_site_id not found');

    // Reject duplicate (site, email).
    const dup = await db.select({ id: schema.portfolioUsers.id })
      .from(schema.portfolioUsers)
      .where(and(
        eq(schema.portfolioUsers.sourceSiteId, body.sourceSiteId),
        eq(schema.portfolioUsers.emailNormalized, emailNorm),
        isNull(schema.portfolioUsers.deletedAt),
      ))
      .limit(1);
    if (dup.length > 0) return reply.conflict('Email already registered on this site');

    const [created] = await db.insert(schema.portfolioUsers).values({
      sourceSiteId:    body.sourceSiteId,
      email:           body.email.trim(),
      emailNormalized: emailNorm,
      name:            body.name ?? null,
      phone:           body.phone ?? null,
      passwordHash:    hashPasswordDevOnly(body.password),
      optInMarketing:  body.optInMarketing ?? false,
      optInAlerts:     body.optInAlerts ?? true,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');

    // Auto-create a personal account with this user as primary member.
    // Per architectural decision: v1 ships UI as 1 user = 1 account; the
    // schema supports v2 multi-member without changes. We always create the
    // account at registration time so saved-searches/listings have a parent.
    const [account] = await db.insert(schema.portfolioAccounts).values({
      sourceSiteId:  body.sourceSiteId,
      agentId:       (await db.select({ agentId: schema.portfolioSites.agentId })
                              .from(schema.portfolioSites)
                              .where(eq(schema.portfolioSites.id, body.sourceSiteId))
                              .limit(1))[0]!.agentId,
      primaryUserId: created.id,
    }).returning();
    if (!account) return reply.internalServerError('Account auto-create failed');

    await db.insert(schema.portfolioAccountMembers).values({
      accountId: account.id,
      userId:    created.id,
      role:      'primary',
    });

    // ── Lead capture: bridge to the CRM ──────────────────────────────
    // Side effect: create (or link to) a CRM contact owned by the agent
    // who owns this site. Failures are swallowed inside the bridge — a
    // CRM outage must NEVER cause the visitor's registration to roll back.
    // The result is included in the response so the frontend can surface
    // diagnostic info if needed (today only the website ignores it).
    const crmLink = await ensureCrmContactForVisitor({
      name:            created.name,
      email:           created.email,
      phone:           created.phone,
      siteDisplayName: site[0]!.displayName,
    });

    const { passwordHash, emailVerifyToken, passwordResetToken, ...safe } = created;
    return reply.code(201).send({ user: safe, account, crmContact: crmLink });
  });
}
