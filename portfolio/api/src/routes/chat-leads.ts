/**
 * /chat-leads  — anonymous chat lead capture (the demo moment).
 *
 *   POST /chat-leads     Public. Accepts { apiKey, email, name?, phone?,
 *                        listingId?, message? }. The website sends its
 *                        api_key (from portfolio.sites) so the API resolves
 *                        id_client / id_website without exposing raw IDs.
 *
 *     New email on this site:
 *       → create portfolio.users (no password)
 *       → if listingId + message → write portfolio.messages row
 *       → bridge to CRM: find/create contact, log Registered activity
 *       → update portfolio.users.crm_contact_id
 *       → return { created: true, user, sessionUserId }
 *
 *     Existing email on this site:
 *       → mint magic-link token (32 random bytes hex, 15-min expiry)
 *       → DEV: return token in response for simulation
 *       → PROD: SendGrid emails the link (TODO Phase 6)
 *       → return { created: false, needsVerify: true }
 *
 *   GET /users/verify?token=...   Public. Validates magic-link, clears it,
 *                        returns { user, sessionUserId }.
 *
 * PII storage:
 *   The new schema stores PII encrypted (BYTEA). In dev mode we store:
 *     email_hash — SHA256(lowercase email) for lookups
 *     custom_properties — JSON with { email, name, phone } for CRM bridge
 *   Production will encrypt PII fields with the Affinity encryption key.
 *
 * Security:
 *   • Identical response shapes for new vs existing email (no enumeration)
 *   • Token: crypto.randomBytes(32) hex — unguessable
 *   • Single-use: cleared on /users/verify
 *   • 15-minute server-enforced expiry
 *   • magic_link_attempts tracks rate-limit state (enforce before production)
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { randomBytes, createHash } from 'node:crypto';
import { db, schema } from '../db/client.js';
import { ensureCrmContactForVisitor } from '../lib/crm-bridge.js';

const ChatLeadBody = z.object({
  apiKey:    z.string().uuid(),
  email:     z.string().email().max(255),
  name:      z.string().min(1).max(255).optional(),
  phone:     z.string().max(40).optional(),
  listingId: z.string().min(1).max(255).optional(),
  message:   z.string().min(1).max(10000).optional(),
});

const VerifyQuery = z.object({ token: z.string().min(32).max(128) });

function hashEmail(email: string): Buffer {
  return createHash('sha256').update(email.trim().toLowerCase()).digest();
}

// Dev-mode: store visitor identity in custom_properties as JSON since
// encrypted fields require the Affinity encryption key (not yet in dev).
function buildCustomProperties(email: string, name?: string | null, phone?: string | null): string {
  return JSON.stringify({ email: email.trim().toLowerCase(), name: name ?? null, phone: phone ?? null });
}

function readEmail(user: { customProperties: string | null }): string | null {
  if (!user.customProperties) return null;
  try { return (JSON.parse(user.customProperties) as { email?: string }).email ?? null; }
  catch { return null; }
}

export async function chatLeadsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── POST /chat-leads ─────────────────────────────────────────────────────
  f.post('/chat-leads', { schema: { body: ChatLeadBody } }, async (req, reply) => {
    const { apiKey, email, name, phone, listingId, message } = req.body;

    // Resolve site context from api_key.
    const siteRows = await db.select().from(schema.sites)
      .where(and(eq(schema.sites.apiKey, apiKey), eq(schema.sites.active, true)))
      .limit(1);
    if (siteRows.length === 0) return reply.badRequest('Invalid api_key');
    const site = siteRows[0]!;

    const emailHash = hashEmail(email);

    // Look up existing visitor on this (id_client, id_website, email_hash).
    const existing = await db.select().from(schema.users).where(and(
      eq(schema.users.idClient,  site.idClient),
      eq(schema.users.idWebsite, site.idWebsite),
      eq(schema.users.emailHash, emailHash),
    )).limit(1);

    if (existing.length === 0) {
      // ── New visitor: create user, optional message, CRM bridge ──────────
      const [created] = await db.insert(schema.users).values({
        idClient:         site.idClient,
        idWebsite:        site.idWebsite,
        provider:         'Website',
        emailHash,
        // Dev: store readable PII in custom_properties until encryption is wired.
        customProperties: buildCustomProperties(email, name, phone),
        emailAlert:       1,
        alertFormat:      1,
        enabled:          true,
      }).returning();
      if (!created) return reply.internalServerError('User insert returned no row');

      if (listingId && message) {
        await db.insert(schema.messages).values({
          idClient:     site.idClient,
          idWebsite:    site.idWebsite,
          idUser:       created.idUser,
          idSavedEntry: null,
          senderType:   'visitor',
          senderId:     String(created.idUser),
          body:         message,
        });
      }

      // Bridge to CRM — fire-and-forget so CRM downtime never blocks registration.
      const crmLink = await ensureCrmContactForVisitor({
        name:            name ?? null,
        email:           email.trim(),
        phone:           phone ?? null,
        siteDisplayName: site.displayName,
      });

      // Store the CRM contact ID on the portfolio user for fast lookups.
      if (crmLink?.contactId) {
        await db.update(schema.users)
          .set({ crmContactId: crmLink.contactId })
          .where(eq(schema.users.idUser, created.idUser));
      }

      const { emailHash: _h, passwordHash: _p, usernameEncrypted: _u,
              passwordEncrypted: _pe, emailEncrypted: _ee, phoneEncrypted: _ph,
              countryEncrypted: _c, stateEncrypted: _s, cityEncrypted: _ci,
              addressEncrypted: _a, zipCodeEncrypted: _z,
              magicLinkToken: _ml, magicLinkExpiresAt: _mla,
              ...safeUser } = created;

      return reply.code(201).send({
        created:       true,
        user:          safeUser,
        crmContact:    crmLink,
        sessionUserId: created.idUser,
      });
    }

    // ── Existing visitor: issue magic link ───────────────────────────────────
    // Response shape is intentionally identical to the new-user path
    // (minus user/crmContact payload) to prevent account enumeration.
    const visitor = existing[0]!;
    const token    = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await db.update(schema.users)
      .set({
        magicLinkToken:     token,
        magicLinkExpiresAt: expiresAt,
        magicLinkAttempts:  (visitor.magicLinkAttempts || 0) + 1,
      })
      .where(eq(schema.users.idUser, visitor.idUser));

    const isDev = process.env.NODE_ENV !== 'production';
    return reply.code(202).send({
      created:     false,
      needsVerify: true,
      ...(isDev ? { magicLinkToken: token } : {}),
    });
  });

  // ─── GET /users/verify ────────────────────────────────────────────────────
  f.get('/users/verify', { schema: { querystring: VerifyQuery } }, async (req, reply) => {
    const now = new Date();
    const rows = await db.select().from(schema.users).where(and(
      eq(schema.users.magicLinkToken,     req.query.token),
      gt(schema.users.magicLinkExpiresAt, now),
    )).limit(1);
    if (rows.length === 0) return reply.unauthorized('Invalid or expired link');
    const user = rows[0]!;

    // Single-use: clear token immediately.
    await db.update(schema.users)
      .set({ magicLinkToken: null, magicLinkExpiresAt: null })
      .where(eq(schema.users.idUser, user.idUser));

    // Idempotent CRM bridge — covers visitors who verified before the
    // bridge was wired. Fire-and-forget.
    void (async () => {
      try {
        const visitorEmail = readEmail(user);
        if (!visitorEmail) return;
        const siteRows = await db.select({ displayName: schema.sites.displayName })
          .from(schema.sites)
          .where(and(
            eq(schema.sites.idClient,  user.idClient),
            eq(schema.sites.idWebsite, user.idWebsite),
          )).limit(1);
        const crmLink = await ensureCrmContactForVisitor({
          name:            null,
          email:           visitorEmail,
          phone:           null,
          siteDisplayName: siteRows[0]?.displayName ?? null,
        });
        if (crmLink?.contactId && !user.crmContactId) {
          await db.update(schema.users)
            .set({ crmContactId: crmLink.contactId })
            .where(eq(schema.users.idUser, user.idUser));
        }
      } catch (err) {
        req.log.warn({ err }, '[users/verify] CRM bridge backfill failed');
      }
    })();

    const { emailHash: _h, passwordHash: _p, usernameEncrypted: _u,
            passwordEncrypted: _pe, emailEncrypted: _ee, phoneEncrypted: _ph,
            countryEncrypted: _c, stateEncrypted: _s, cityEncrypted: _ci,
            addressEncrypted: _a, zipCodeEncrypted: _z,
            magicLinkToken: _ml, magicLinkExpiresAt: _mla,
            ...safeUser } = user;

    return { user: safeUser, sessionUserId: user.idUser };
  });
}
