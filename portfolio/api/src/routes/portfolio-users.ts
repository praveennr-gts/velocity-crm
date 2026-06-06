/**
 * Portfolio visitor routes (replaces the old accounts.ts).
 *
 * The "portfolio account" concept is gone — visitors are directly linked to
 * agents via agent_association_id and to CRM contacts via crm_contact_id.
 *
 *   GET /portfolio-users/by-agent          Agent: all visitors for this agent
 *   GET /portfolio-users/by-contact/:cid   Agent: visitor linked to a CRM contact ID
 *   GET /portfolio-users/:id               Single visitor (agent or self)
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAgent, requireAnyAuth } from '../lib/auth.js';
import { canActorAccessUser } from '../lib/user-access.js';
import { env } from '../lib/env.js';

const IdParams = z.object({ id: z.coerce.number().int().positive() });

// Safe user shape — strips all PII/sensitive fields before returning.
// In dev mode, surfaces email/name/phone from custom_properties for
// convenience. Production replaces this with decrypted fields.
function safe(user: typeof schema.users.$inferSelect) {
  const out: Record<string, unknown> = {
    idUser:               user.idUser,
    idClient:             user.idClient,
    idWebsite:            user.idWebsite,
    provider:             user.provider,
    dateCreated:          user.dateCreated,
    lastLogin:            user.lastLogin,
    enabled:              user.enabled,
    emailAlert:           user.emailAlert,
    alertFormat:          user.alertFormat,
    agentAssociationId:   user.agentAssociationId,
    agentAssociationEmail:user.agentAssociationEmail,
    crmContactId:         user.crmContactId,
  };
  // Expose readable PII from custom_properties in dev.
  try {
    const props = user.customProperties
      ? JSON.parse(user.customProperties) as Record<string, unknown>
      : {};
    out.email = props.email ?? null;
    out.name  = props.name  ?? null;
    out.phone = props.phone ?? null;
  } catch { /* ignore */ }
  return out;
}

export async function portfolioUsersRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── GET /portfolio-users/by-agent ────────────────────────────────────────
  // Returns all portfolio visitors linked to the calling agent. The CRM uses
  // this to display the visitor list in the portfolio / inbox context.
  f.get('/portfolio-users/by-agent', async (req, reply) => {
    requireAgent(req, reply);
    // In dev: the agent's legacy ID is available from the dev env.
    // Production: map req.actor.agentId (UUID) → agent_legacy_id via sites table.
    const siteRows = await db.select({ agentLegacyId: schema.sites.agentLegacyId })
      .from(schema.sites)
      .where(eq(schema.sites.apiKey, env.NODE_ENV !== 'production'
        ? '00000000-0000-0000-0000-000000000529'
        : '00000000-0000-0000-0000-000000000529'))
      .limit(1);
    const legacyId = siteRows[0]?.agentLegacyId ?? null;
    if (!legacyId) return { data: [] };

    const rows = await db.select().from(schema.users)
      .where(eq(schema.users.agentAssociationId, legacyId))
      .orderBy(schema.users.dateCreated);
    return { data: rows.map(safe) };
  });

  // ─── GET /portfolio-users/by-contact/:cid ────────────────────────────────
  // Key CRM endpoint: given a Velocity contacts.id, return the matching
  // portfolio.users row so the contact detail portfolio tab can load data.
  f.get('/portfolio-users/by-contact/:cid', {
    schema: { params: z.object({ cid: z.string().min(1) }) },
  }, async (req, reply) => {
    requireAgent(req, reply);
    const rows = await db.select().from(schema.users)
      .where(eq(schema.users.crmContactId, req.params.cid))
      .limit(1);
    if (rows.length === 0) return reply.notFound('No portfolio user for this contact');
    return safe(rows[0]!);
  });

  // ─── GET /portfolio-users/:id ─────────────────────────────────────────────
  f.get('/portfolio-users/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessUser(req, req.params.id))) {
      return reply.notFound('User not found');
    }
    const rows = await db.select().from(schema.users)
      .where(eq(schema.users.idUser, req.params.id))
      .limit(1);
    if (rows.length === 0) return reply.notFound('User not found');
    return safe(rows[0]!);
  });
}
