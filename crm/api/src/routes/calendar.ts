/**
 * Calendar routes — thin view over activities for the calendar UI.
 *
 *   GET    /calendar/events         list activities in a date range
 *   DELETE /calendar/events/:id     soft-delete alias for DELETE /activities/:id
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

const ListQuery = z.object({
  from:      z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to:        z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  contactId: z.string().uuid().optional(),
  limit:     z.coerce.number().int().positive().max(1000).default(500),
});

const IdParams = z.object({ id: z.string().uuid() });

export async function calendarRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List events ───────────────────────────────────────────────────────────
  f.get('/calendar/events', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { from, to, contactId, limit } = req.query;

    const conditions = [
      eq(schema.activities.orgId, orgId),
      eq(schema.activities.agentId, agentId),
      isNull(schema.activities.deletedAt),
    ];
    if (from)      conditions.push(gte(schema.activities.d, from));
    if (to)        conditions.push(lte(schema.activities.d, to));
    if (contactId) conditions.push(eq(schema.activities.contactId, contactId));

    return db.select().from(schema.activities)
      .where(and(...conditions))
      .orderBy(asc(schema.activities.d), asc(schema.activities.dt))
      .limit(limit);
  });

  // ─── Delete event ──────────────────────────────────────────────────────────
  f.delete('/calendar/events/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const before = await db.select().from(schema.activities).where(and(
      eq(schema.activities.id, id),
      eq(schema.activities.orgId, orgId),
      eq(schema.activities.agentId, agentId),
      isNull(schema.activities.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Event not found');

    await db.update(schema.activities)
      .set({ deletedAt: new Date() })
      .where(and(eq(schema.activities.id, id), eq(schema.activities.orgId, orgId)));

    await recordAudit({
      request: req, action: 'delete', entityType: 'activity', entityId: id, before: before[0],
    });

    return reply.code(204).send();
  });
}
