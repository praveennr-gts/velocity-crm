/**
 * Tasks routes.
 *
 *   GET    /tasks               list (filter: contactId)
 *   POST   /tasks               create
 *   PATCH  /tasks/:id           partial update (title, dueAt, completedAt)
 *   DELETE /tasks/:id           soft delete
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

const TaskBody = z.object({
  contactId:   z.string().uuid().nullish(),
  title:       z.string().min(1).max(500),
  dueAt:       z.string().datetime().nullish(),
  completedAt: z.string().datetime().nullish(),
});

const CreateBody = TaskBody;
const UpdateBody = TaskBody.partial();
const IdParams   = z.object({ id: z.string().uuid() });
const ListQuery  = z.object({
  contactId: z.string().uuid().optional(),
  limit:     z.coerce.number().int().positive().max(200).default(100),
  offset:    z.coerce.number().int().nonnegative().default(0),
});

export async function tasksRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ──────────────────────────────────────────────────────────────────
  f.get('/tasks', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { contactId, limit, offset } = req.query;

    const conditions = [
      eq(schema.tasks.orgId, orgId),
      eq(schema.tasks.agentId, agentId),
      isNull(schema.tasks.deletedAt),
    ];
    if (contactId) conditions.push(eq(schema.tasks.contactId, contactId));

    const rows = await db.select().from(schema.tasks).where(and(...conditions))
      .orderBy(asc(schema.tasks.dueAt), desc(schema.tasks.createdAt))
      .limit(limit).offset(offset);

    return rows;
  });

  // ─── Create ────────────────────────────────────────────────────────────────
  f.post('/tasks', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;

    const [created] = await db.insert(schema.tasks).values({
      orgId, agentId,
      contactId:   body.contactId   ?? null,
      title:       body.title,
      dueAt:       body.dueAt       ? new Date(body.dueAt)       : null,
      completedAt: body.completedAt ? new Date(body.completedAt) : null,
    }).returning();

    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req, action: 'create', entityType: 'task', entityId: created.id, after: created,
    });

    return reply.code(201).send(created);
  });

  // ─── Update ────────────────────────────────────────────────────────────────
  f.patch('/tasks/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    const before = await db.select().from(schema.tasks).where(and(
      eq(schema.tasks.id, id),
      eq(schema.tasks.orgId, orgId),
      eq(schema.tasks.agentId, agentId),
      isNull(schema.tasks.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Task not found');

    const setVals: Record<string, unknown> = { ...body, updatedAt: new Date() };
    if (body.dueAt       !== undefined) setVals.dueAt       = body.dueAt       ? new Date(body.dueAt)       : null;
    if (body.completedAt !== undefined) setVals.completedAt = body.completedAt ? new Date(body.completedAt) : null;

    const [updated] = await db.update(schema.tasks)
      .set(setVals)
      .where(and(eq(schema.tasks.id, id), eq(schema.tasks.orgId, orgId)))
      .returning();

    await recordAudit({
      request: req, action: 'update', entityType: 'task', entityId: id,
      before: before[0], after: updated,
    });

    return updated;
  });

  // ─── Delete ────────────────────────────────────────────────────────────────
  f.delete('/tasks/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const before = await db.select().from(schema.tasks).where(and(
      eq(schema.tasks.id, id),
      eq(schema.tasks.orgId, orgId),
      eq(schema.tasks.agentId, agentId),
      isNull(schema.tasks.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Task not found');

    await db.update(schema.tasks)
      .set({ deletedAt: new Date() })
      .where(and(eq(schema.tasks.id, id), eq(schema.tasks.orgId, orgId)));

    await recordAudit({
      request: req, action: 'delete', entityType: 'task', entityId: id, before: before[0],
    });

    return reply.code(204).send();
  });
}
