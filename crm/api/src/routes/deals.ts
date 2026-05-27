/**
 * Deals routes.
 *
 *   GET    /deals              list (filter: contactId)
 *   POST   /deals              create
 *   PATCH  /deals/:id          partial update
 *   DELETE /deals/:id          soft delete
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

const DEAL_STAGES = ['Prospect', 'Active', 'Under Contract', 'Closed Won', 'Closed Lost'] as const;

const DealBody = z.object({
  contactId: z.string().uuid().nullish(),
  title:     z.string().min(1).max(500),
  value:     z.number().nonnegative().nullish(),
  stage:     z.enum(DEAL_STAGES).optional(),
  closeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  notes:     z.string().max(5000).nullish(),
});

const CreateBody = DealBody;
const UpdateBody = DealBody.partial();
const IdParams   = z.object({ id: z.string().uuid() });
const ListQuery  = z.object({
  contactId: z.string().uuid().optional(),
  stage:     z.enum(DEAL_STAGES).optional(),
  limit:     z.coerce.number().int().positive().max(200).default(100),
  offset:    z.coerce.number().int().nonnegative().default(0),
});

export async function dealsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ──────────────────────────────────────────────────────────────────
  f.get('/deals', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { contactId, stage, limit, offset } = req.query;

    const conditions = [
      eq(schema.deals.orgId, orgId),
      eq(schema.deals.agentId, agentId),
      isNull(schema.deals.deletedAt),
    ];
    if (contactId) conditions.push(eq(schema.deals.contactId, contactId));
    if (stage)     conditions.push(eq(schema.deals.stage, stage));

    const rows = await db.select().from(schema.deals).where(and(...conditions))
      .orderBy(desc(schema.deals.createdAt))
      .limit(limit).offset(offset);

    return rows;
  });

  // ─── Create ────────────────────────────────────────────────────────────────
  f.post('/deals', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;

    const [created] = await db.insert(schema.deals).values({
      orgId, agentId,
      contactId: body.contactId ?? null,
      title:     body.title,
      value:     body.value != null ? String(body.value) : null,
      stage:     body.stage ?? 'Prospect',
      closeDate: body.closeDate ?? null,
      notes:     body.notes ?? null,
    }).returning();

    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req, action: 'create', entityType: 'deal', entityId: created.id, after: created,
    });

    return reply.code(201).send(created);
  });

  // ─── Update ────────────────────────────────────────────────────────────────
  f.patch('/deals/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    const before = await db.select().from(schema.deals).where(and(
      eq(schema.deals.id, id),
      eq(schema.deals.orgId, orgId),
      eq(schema.deals.agentId, agentId),
      isNull(schema.deals.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Deal not found');

    const setVals: Record<string, unknown> = { ...body, updatedAt: new Date() };
    if (body.value !== undefined) setVals.value = body.value != null ? String(body.value) : null;

    const [updated] = await db.update(schema.deals)
      .set(setVals)
      .where(and(eq(schema.deals.id, id), eq(schema.deals.orgId, orgId)))
      .returning();

    await recordAudit({
      request: req, action: 'update', entityType: 'deal', entityId: id,
      before: before[0], after: updated,
    });

    return updated;
  });

  // ─── Delete ────────────────────────────────────────────────────────────────
  f.delete('/deals/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const before = await db.select().from(schema.deals).where(and(
      eq(schema.deals.id, id),
      eq(schema.deals.orgId, orgId),
      eq(schema.deals.agentId, agentId),
      isNull(schema.deals.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Deal not found');

    await db.update(schema.deals)
      .set({ deletedAt: new Date() })
      .where(and(eq(schema.deals.id, id), eq(schema.deals.orgId, orgId)));

    await recordAudit({
      request: req, action: 'delete', entityType: 'deal', entityId: id, before: before[0],
    });

    return reply.code(204).send();
  });
}
