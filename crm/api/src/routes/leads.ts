/**
 * Leads routes.
 *
 *   GET    /leads                 list (filters: status, source)
 *   GET    /leads/:id             single
 *   POST   /leads                 create
 *   PATCH  /leads/:id             partial update
 *   DELETE /leads/:id             soft delete
 *
 * Tenant scoped via request.scope. In the future, an unauthenticated webhook
 * variant of POST /leads will land at /webhooks/leads with HMAC verification —
 * separate route file to keep auth boundaries explicit.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

const LEAD_STATUSES = ['new','matched','converted','dismissed'] as const;

const LeadBody = z.object({
  contactId: z.string().uuid().nullish(),
  name:      z.string().max(255).nullish(),
  email:     z.string().email().max(255).nullish(),
  phone:     z.string().max(40).nullish(),
  source:    z.string().max(100).nullish(),
  message:   z.string().max(10000).nullish(),
  listing:   z.string().max(500).nullish(),
  status:    z.enum(LEAD_STATUSES).optional(),
}).refine((v) => !!(v.name || v.email || v.phone), {
  message: 'At least one of name, email, or phone must be provided',
});

const CreateBody = LeadBody;
// Update doesn't require the at-least-one-of refinement.
const UpdateBody = z.object({
  contactId: z.string().uuid().nullish(),
  name:      z.string().max(255).nullish(),
  email:     z.string().email().max(255).nullish(),
  phone:     z.string().max(40).nullish(),
  source:    z.string().max(100).nullish(),
  message:   z.string().max(10000).nullish(),
  listing:   z.string().max(500).nullish(),
  status:    z.enum(LEAD_STATUSES).optional(),
}).partial();

const ListQuery = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  source: z.string().optional(),
  limit:  z.coerce.number().int().positive().max(200).default(50),
  offset: z.coerce.number().int().nonnegative().default(0),
});

const IdParams = z.object({ id: z.string().uuid() });

export async function leadsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ──────────────────────────────────────────────────────────────
  f.get('/leads', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { status, source, limit, offset } = req.query;
    const conditions = [
      eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId),
      isNull(schema.leads.deletedAt),
    ];
    if (status) conditions.push(eq(schema.leads.status, status));
    if (source) conditions.push(eq(schema.leads.source, source));

    const [rows, countRows] = await Promise.all([
      db.select().from(schema.leads).where(and(...conditions))
        .orderBy(desc(schema.leads.receivedAt))
        .limit(limit).offset(offset),
      db.select({ total: sql<number>`count(*)::int` }).from(schema.leads).where(and(...conditions)),
    ]);
    const total = countRows[0]?.total ?? 0;
    return { data: rows, pagination: { total, limit, offset, returned: rows.length } };
  });

  // ─── Get one ───────────────────────────────────────────────────────────
  f.get('/leads/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const rows = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id),
      eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId),
      isNull(schema.leads.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Lead not found');
    return rows[0];
  });

  // ─── Create ────────────────────────────────────────────────────────────
  f.post('/leads', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;
    const [created] = await db.insert(schema.leads).values({
      orgId, agentId,
      contactId: body.contactId ?? null,
      name:      body.name ?? null,
      email:     body.email ?? null,
      phone:     body.phone ?? null,
      source:    body.source ?? null,
      message:   body.message ?? null,
      listing:   body.listing ?? null,
      status:    body.status ?? 'new',
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req, action: 'create', entityType: 'lead', entityId: created.id, after: created,
    });
    return reply.code(201).send(created);
  });

  // ─── Update ────────────────────────────────────────────────────────────
  f.patch('/leads/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    const before = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id),
      eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId),
      isNull(schema.leads.deletedAt),
    )).limit(1);
    if (before.length === 0) return reply.notFound('Lead not found');

    const [updated] = await db.update(schema.leads)
      .set(body)
      .where(and(
        eq(schema.leads.id, id),
        eq(schema.leads.orgId, orgId),
        eq(schema.leads.agentId, agentId),
      ))
      .returning();

    await recordAudit({
      request: req, action: 'update', entityType: 'lead', entityId: id,
      before: before[0], after: updated,
    });
    return updated;
  });

  // ─── Soft delete ───────────────────────────────────────────────────────
  f.delete('/leads/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const before = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id),
      eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId),
      isNull(schema.leads.deletedAt),
    )).limit(1);
    if (before.length === 0) return reply.notFound('Lead not found');

    await db.update(schema.leads)
      .set({ deletedAt: new Date() })
      .where(and(
        eq(schema.leads.id, id),
        eq(schema.leads.orgId, orgId),
        eq(schema.leads.agentId, agentId),
      ));

    await recordAudit({
      request: req, action: 'delete', entityType: 'lead', entityId: id, before: before[0],
    });
    return reply.code(204).send();
  });
}
