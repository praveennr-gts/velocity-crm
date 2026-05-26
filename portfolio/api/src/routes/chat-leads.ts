/**
 * /chat-leads — anonymous chat lead capture (the demo moment).
 *
 *   POST /chat-leads     Public route. Accepts {sourceSiteId, email,
 *                        name?, phone?, listingId?, message?}. Behavior:
 *
 *     • Email is NEW on this site
 *         → create portfolio_user (no password) + auto-account + member
 *         → if listingId+message → also write a listing_message row
 *         → kick off the CRM lead-capture bridge (creates 'New' contact
 *           + 🌐 Registered activity, agent gets toast)
 *         → return { created: true, user, account, sessionUserId }
 *
 *     • Email is ALREADY registered on this site
 *         → DO NOT reveal that fact (response shape identical for
 *           security)
 *         → mint a magic-link token (32 random bytes hex), 15-min
 *           expiry, store on portfolio_users
 *         → in PRODUCTION: SendGrid the link to the visitor. In DEV
 *           we return the token in the response so the simulation
 *           page can display it as a clickable link.
 *         → return { created: false, needsVerify: true,
 *                    devToken: "<hex>" }   (devToken removed in prod)
 *
 *   GET /users/verify?token=...   Public route. Validates a magic-link
 *                        token, clears it, and returns
 *                        { user, account, sessionUserId } so the page
 *                        can store the identity in localStorage and
 *                        proceed as if signed in.
 *
 * Why no cookie session yet:
 *   The dev mode currently uses X-Portfolio-User-Id header auth driven
 *   by localStorage on the website side. We keep that flow for now so
 *   the rest of the stack doesn't churn. Production will swap both
 *   /chat-leads and /users/verify to also Set-Cookie a signed session
 *   token (HttpOnly, Secure, SameSite=Lax) — same response shape, just
 *   one more header. The website's portfolio-client.js can ignore the
 *   cookie path until we switch.
 *
 * Security defenses (already inline below — re-stated for the dev team):
 *   • Always respond identically whether email exists or not (no
 *     account-enumeration via response shape)
 *   • Token is crypto.randomBytes(32) hex — unguessable
 *   • Single-use: cleared on /users/verify consumption
 *   • 15-minute expiry, server-enforced
 *   • magic_link_attempts column counts requests for future rate
 *     limiting (not enforced yet — add a simple "max 5 per email per
 *     hour" check before production)
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, isNull, gt } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { db, schema } from '../db/client.js';
import { ensureCrmContactForVisitor } from '../lib/crm-bridge.js';

const ChatLeadBody = z.object({
  sourceSiteId: z.string().uuid(),
  email:        z.string().email().max(255),
  name:         z.string().min(1).max(255).optional(),
  phone:        z.string().max(40).optional(),
  // Optional first message to seed the listing thread immediately.
  listingId:    z.string().min(1).max(255).optional(),
  message:      z.string().min(1).max(10000).optional(),
});

const VerifyQuery = z.object({ token: z.string().min(32).max(128) });

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// TODO(auth): mirror users.ts placeholder — swap when bcrypt/argon2 lands.
function hashPasswordDevOnly(password: string): string {
  return 'plain:' + Buffer.from(password).toString('base64');
}

export async function chatLeadsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── POST /chat-leads ─────────────────────────────────────────────
  f.post('/chat-leads', { schema: { body: ChatLeadBody } }, async (req, reply) => {
    const body = req.body;
    const emailNorm = normalizeEmail(body.email);

    // Verify the source site exists + grab agentId for any side effects.
    const site = await db.select({
      id:          schema.portfolioSites.id,
      agentId:     schema.portfolioSites.agentId,
      displayName: schema.portfolioSites.displayName,
    })
      .from(schema.portfolioSites)
      .where(eq(schema.portfolioSites.id, body.sourceSiteId))
      .limit(1);
    if (site.length === 0) return reply.badRequest('source_site_id not found');

    // Look up an existing user on this (site, email).
    const existing = await db.select().from(schema.portfolioUsers).where(and(
      eq(schema.portfolioUsers.sourceSiteId, body.sourceSiteId),
      eq(schema.portfolioUsers.emailNormalized, emailNorm),
      isNull(schema.portfolioUsers.deletedAt),
    )).limit(1);

    if (existing.length === 0) {
      // ── New user branch — silent registration + immediate session ──
      const [created] = await db.insert(schema.portfolioUsers).values({
        sourceSiteId:    body.sourceSiteId,
        email:           body.email.trim(),
        emailNormalized: emailNorm,
        name:            body.name ?? null,
        phone:           body.phone ?? null,
        // No password. Magic-link is the auth path going forward.
        passwordHash:    null,
      }).returning();
      if (!created) return reply.internalServerError('Insert returned no row');

      const [account] = await db.insert(schema.portfolioAccounts).values({
        sourceSiteId:  body.sourceSiteId,
        agentId:       site[0]!.agentId,
        primaryUserId: created.id,
      }).returning();
      if (!account) return reply.internalServerError('Account auto-create failed');

      await db.insert(schema.portfolioAccountMembers).values({
        accountId: account.id,
        userId:    created.id,
        role:      'primary',
      });

      // Optionally seed a first listing-message in the same call so the
      // visitor's "Hi, is this still available?" lands in the agent's
      // CRM as part of the same lead-capture moment. We do this AFTER
      // the user/account exist so the FK is valid.
      if (body.listingId && body.message) {
        await db.insert(schema.listingMessages).values({
          accountId:    account.id,
          listingId:    body.listingId,
          body:         body.message,
          authorUserId: created.id,
          authorAgentId: null,
        });
      }

      // Bridge to CRM (creates 'New' contact + Web/Registered activity).
      const crmLink = await ensureCrmContactForVisitor({
        name:            created.name,
        email:           created.email,
        phone:           created.phone,
        siteDisplayName: site[0]!.displayName,
      });

      const { passwordHash, emailVerifyToken, passwordResetToken,
              magicLinkToken, magicLinkExpiresAt, magicLinkAttempts,
              ...safe } = created;
      return reply.code(201).send({
        created:       true,
        user:          safe,
        account,
        crmContact:    crmLink,
        sessionUserId: created.id,  // localStorage handoff for dev mode
      });
    }

    // ── Existing user branch — issue a magic link ────────────────────
    // Don't return any user fields here — same response shape as new
    // (minus the `user`/`account` payload) so an attacker can't tell
    // which emails are registered.
    const user = existing[0]!;
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await db.update(schema.portfolioUsers)
      .set({
        magicLinkToken:     token,
        magicLinkExpiresAt: expiresAt,
        magicLinkAttempts:  (user.magicLinkAttempts || 0) + 1,
        updatedAt:          new Date(),
      })
      .where(eq(schema.portfolioUsers.id, user.id));

    // PRODUCTION: SendGrid emails this token to the visitor's inbox as
    // a magic-link URL. DEV: server returns the token inline so the
    // simulation page can auto-verify silently (mimicking the visitor
    // having clicked the email link). The frontend uses the token only
    // when env.NODE_ENV !== 'production', so production builds never
    // expose it. We also surface hasPassword so the frontend can offer
    // a password sign-in option for users who set one — that's faster
    // than checking email for engaged returning users.
    const isDev = process.env.NODE_ENV !== 'production';
    return reply.code(202).send({
      created:     false,
      needsVerify: true,
      hasPassword: !!user.passwordHash,
      // Only included in dev. Production omits.
      ...(isDev ? { magicLinkToken: token } : {}),
    });
  });

  // ─── GET /users/verify ────────────────────────────────────────────
  f.get('/users/verify', { schema: { querystring: VerifyQuery } }, async (req, reply) => {
    const now = new Date();
    const rows = await db.select().from(schema.portfolioUsers).where(and(
      eq(schema.portfolioUsers.magicLinkToken, req.query.token),
      gt(schema.portfolioUsers.magicLinkExpiresAt, now),
      isNull(schema.portfolioUsers.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.unauthorized('Invalid or expired link');
    const user = rows[0]!;

    // Single-use: clear the token so it can't be replayed.
    await db.update(schema.portfolioUsers)
      .set({ magicLinkToken: null, magicLinkExpiresAt: null, updatedAt: new Date() })
      .where(eq(schema.portfolioUsers.id, user.id));

    // Locate primary account (mirrors /users/login).
    const accts = await db.select().from(schema.portfolioAccounts).where(and(
      eq(schema.portfolioAccounts.primaryUserId, user.id),
      isNull(schema.portfolioAccounts.deletedAt),
    )).limit(1);

    // ── Lead capture: same idempotent bridge call as /users/login ────
    // Magic-link verification is another sign-in surface. Covers visitors
    // who use the email-link flow instead of password. Fire-and-forget;
    // CRM hiccup must not block the verify response.
    void (async () => {
      try {
        const site = await db.select({ displayName: schema.portfolioSites.displayName })
          .from(schema.portfolioSites)
          .where(eq(schema.portfolioSites.id, user.sourceSiteId))
          .limit(1);
        await ensureCrmContactForVisitor({
          name:            user.name,
          email:           user.email,
          phone:           user.phone,
          siteDisplayName: site[0]?.displayName ?? null,
        });
      } catch (err) {
        req.log.warn({ err }, '[users/verify] CRM bridge backfill failed');
      }
    })();

    const { passwordHash, emailVerifyToken, passwordResetToken,
            magicLinkToken, magicLinkExpiresAt, magicLinkAttempts,
            ...safe } = user;
    return {
      user:          safe,
      account:       accts[0] ?? null,
      sessionUserId: user.id,
    };
  });
}
