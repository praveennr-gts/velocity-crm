/**
 * Visitor identity routes.
 *
 *   GET    /users/me       Current visitor's profile (visitor auth required)
 *   PATCH  /users/me       Update name / phone / opt-in prefs
 *   POST   /users/login    Sign-in for returning visitors
 *   POST   /users/register Create new visitor account
 *
 * PII storage (dev mode):
 *   All PII is stored in custom_properties as JSON until the Affinity
 *   encryption key is wired. email_hash (SHA256) is used for lookups.
 *   In production: encrypt into *_encrypted BYTEA fields and clear
 *   custom_properties.
 *
 * Auth:
 *   Dev mode accepts X-Portfolio-User-Id header (see lib/auth.ts).
 *   Production: cookie-based session token (TODO Phase 3).
 *
 * TODO(auth): Replace hashPasswordDevOnly with bcrypt/argon2id before production.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { db, schema } from '../db/client.js';
import { requireVisitor } from '../lib/auth.js';
import { ensureCrmContactForVisitor } from '../lib/crm-bridge.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

function hashEmail(email: string): Buffer {
  return createHash('sha256').update(email.trim().toLowerCase()).digest();
}

function buildCustomProperties(
  email: string, name?: string | null, phone?: string | null, extra?: Record<string, unknown>
): string {
  return JSON.stringify({ email: email.trim().toLowerCase(), name: name ?? null, phone: phone ?? null, ...extra });
}

function readProp<T>(user: { customProperties: string | null }, key: string): T | null {
  if (!user.customProperties) return null;
  try { return ((JSON.parse(user.customProperties) as Record<string, unknown>)[key] as T) ?? null; }
  catch { return null; }
}

// TODO(auth): Replace with bcrypt/argon2id. Dev-only — never ship to production.
function hashPasswordDevOnly(password: string): string {
  return 'plain:' + Buffer.from(password).toString('base64');
}

const SAFE_FIELDS_EXCLUDE = [
  'emailHash', 'passwordHash', 'usernameEncrypted', 'passwordEncrypted',
  'emailEncrypted', 'phoneEncrypted', 'countryEncrypted', 'stateEncrypted',
  'cityEncrypted', 'addressEncrypted', 'zipCodeEncrypted',
  'magicLinkToken', 'magicLinkExpiresAt',
] as const;

function safeUser(user: typeof schema.users.$inferSelect) {
  const out = { ...user } as Record<string, unknown>;
  for (const k of SAFE_FIELDS_EXCLUDE) delete out[k];
  // In dev, surface name/phone/email from custom_properties for convenience.
  try {
    const props = user.customProperties ? JSON.parse(user.customProperties) as Record<string, unknown> : {};
    out.email = props.email ?? null;
    out.name  = props.name  ?? null;
    out.phone = props.phone ?? null;
  } catch { /* ignore */ }
  return out;
}

// ── Zod schemas ───────────────────────────────────────────────────────────────

const LoginBody = z.object({
  apiKey:   z.string().uuid(),
  email:    z.string().email().max(255),
  password: z.string().min(1).max(200),
});

const RegisterBody = z.object({
  apiKey:         z.string().uuid(),
  email:          z.string().email().max(255),
  password:       z.string().min(8).max(200),
  name:           z.string().max(255).optional(),
  phone:          z.string().max(40).optional(),
  optInMarketing: z.boolean().optional(),
  optInAlerts:    z.boolean().optional(),
});

const UpdateMeBody = z.object({
  name:           z.string().max(255).nullish(),
  phone:          z.string().max(40).nullish(),
  optInMarketing: z.boolean().optional(),
  optInAlerts:    z.boolean().optional(),
});

// ── Routes ────────────────────────────────────────────────────────────────────

export async function usersRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── GET /users/me ────────────────────────────────────────────────────────
  f.get('/users/me', async (req, reply) => {
    requireVisitor(req, reply);
    const rows = await db.select().from(schema.users)
      .where(eq(schema.users.idUser, Number(req.actor.userId)))
      .limit(1);
    if (rows.length === 0) return reply.notFound('User not found');
    return safeUser(rows[0]!);
  });

  // ─── PATCH /users/me ──────────────────────────────────────────────────────
  f.patch('/users/me', { schema: { body: UpdateMeBody } }, async (req, reply) => {
    requireVisitor(req, reply);
    const idUser = Number(req.actor.userId);
    const rows   = await db.select().from(schema.users)
      .where(eq(schema.users.idUser, idUser)).limit(1);
    if (rows.length === 0) return reply.notFound('User not found');
    const existing = rows[0]!;

    // Update custom_properties with new name/phone while preserving existing email.
    const currentEmail = readProp<string>(existing, 'email') ?? '';
    const newProps = buildCustomProperties(
      currentEmail,
      req.body.name !== undefined ? req.body.name : readProp<string>(existing, 'name'),
      req.body.phone !== undefined ? req.body.phone : readProp<string>(existing, 'phone'),
    );

    const [updated] = await db.update(schema.users)
      .set({ customProperties: newProps })
      .where(eq(schema.users.idUser, idUser))
      .returning();
    if (!updated) return reply.notFound('User not found');
    return safeUser(updated);
  });

  // ─── POST /users/login ────────────────────────────────────────────────────
  f.post('/users/login', { schema: { body: LoginBody } }, async (req, reply) => {
    const { apiKey, email, password } = req.body;

    const siteRows = await db.select({ idClient: schema.sites.idClient, idWebsite: schema.sites.idWebsite, displayName: schema.sites.displayName })
      .from(schema.sites)
      .where(and(eq(schema.sites.apiKey, apiKey), eq(schema.sites.active, true)))
      .limit(1);
    if (siteRows.length === 0) return reply.badRequest('Invalid api_key');
    const site = siteRows[0]!;

    const emailHash = hashEmail(email);
    const rows = await db.select().from(schema.users).where(and(
      eq(schema.users.idClient,  site.idClient),
      eq(schema.users.idWebsite, site.idWebsite),
      eq(schema.users.emailHash, emailHash),
    )).limit(1);
    if (rows.length === 0) return reply.unauthorized('Invalid email or password');
    const user = rows[0]!;

    if (!user.passwordHash || user.passwordHash !== hashPasswordDevOnly(password)) {
      return reply.unauthorized('Invalid email or password');
    }

    // Fire-and-forget CRM bridge to backfill any pre-bridge registrations.
    void (async () => {
      try {
        const crmLink = await ensureCrmContactForVisitor({
          name:            readProp<string>(user, 'name'),
          email:           email.trim(),
          phone:           readProp<string>(user, 'phone'),
          siteDisplayName: site.displayName,
        });
        if (crmLink?.contactId && !user.crmContactId) {
          await db.update(schema.users)
            .set({ crmContactId: crmLink.contactId })
            .where(eq(schema.users.idUser, user.idUser));
        }
      } catch (err) {
        req.log.warn({ err }, '[users/login] CRM bridge backfill failed');
      }
    })();

    return { user: safeUser(user), sessionUserId: user.idUser };
  });

  // ─── POST /users/register ─────────────────────────────────────────────────
  f.post('/users/register', { schema: { body: RegisterBody } }, async (req, reply) => {
    const { apiKey, email, password, name, phone } = req.body;

    const siteRows = await db.select().from(schema.sites)
      .where(and(eq(schema.sites.apiKey, apiKey), eq(schema.sites.active, true)))
      .limit(1);
    if (siteRows.length === 0) return reply.badRequest('Invalid api_key');
    const site = siteRows[0]!;

    const emailHash = hashEmail(email);

    // Reject duplicate (id_client, id_website, email_hash).
    const dup = await db.select({ idUser: schema.users.idUser })
      .from(schema.users)
      .where(and(
        eq(schema.users.idClient,  site.idClient),
        eq(schema.users.idWebsite, site.idWebsite),
        eq(schema.users.emailHash, emailHash),
      )).limit(1);
    if (dup.length > 0) return reply.conflict('Email already registered on this site');

    const [created] = await db.insert(schema.users).values({
      idClient:         site.idClient,
      idWebsite:        site.idWebsite,
      provider:         'Website',
      emailHash,
      passwordHash:     hashPasswordDevOnly(password),
      customProperties: buildCustomProperties(email, name, phone),
      emailAlert:       req.body.optInAlerts !== false ? 1 : 0,
      alertFormat:      1,
      enabled:          true,
    }).returning();
    if (!created) return reply.internalServerError('User insert returned no row');

    // Bridge to CRM — failure never rolls back registration.
    const crmLink = await ensureCrmContactForVisitor({
      name:            name ?? null,
      email:           email.trim(),
      phone:           phone ?? null,
      siteDisplayName: site.displayName,
    });

    if (crmLink?.contactId) {
      await db.update(schema.users)
        .set({ crmContactId: crmLink.contactId })
        .where(eq(schema.users.idUser, created.idUser));
    }

    return reply.code(201).send({
      user:          safeUser(created),
      crmContact:    crmLink,
      sessionUserId: created.idUser,
    });
  });
}
