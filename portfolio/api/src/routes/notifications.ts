/**
 * notifications routes — in-app notification feed for visitors and agents.
 *
 *   GET    /notifications              List the current actor's notifications
 *                                      (newest first; ?unread=true to filter)
 *   GET    /notifications/unread-count Cheap badge endpoint
 *   PATCH  /notifications/:id/read     Mark a single notification as read
 *   POST   /notifications/mark-all-read Bulk mark all unread for the actor
 *
 * Notifications are CREATED server-side as side effects of other actions
 * (e.g. agent suggests a listing → visitor gets a notification). There's no
 * public POST endpoint — the API decides when to write notifications.
 *
 * Recipient is XOR — every notification has either recipient_user_id (for
 * visitors) or recipient_agent_id (for agents), never both.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAnyAuth } from '../lib/auth.js';

const IdParams = z.object({ id: z.string().uuid() });
const ListQuery = z.object({
  unread: z.coerce.boolean().default(false),
  limit:  z.coerce.number().int().min(1).max(200).default(50),
});

/** Build the "for this actor" predicate. */
function actorRecipientCondition(actor: NonNullable<import('fastify').FastifyRequest['actor']>) {
  return actor.type === 'visitor'
    ? eq(schema.notifications.recipientUserId,  actor.userId)
    : eq(schema.notifications.recipientAgentId, actor.agentId);
}

export async function notificationsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ───────────────────────────────────────────────────────────
  f.get('/notifications', { schema: { querystring: ListQuery } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const conditions = [actorRecipientCondition(req.actor!)];
    if (req.query.unread) conditions.push(isNull(schema.notifications.readAt));
    const rows = await db.select().from(schema.notifications)
      .where(and(...conditions))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(req.query.limit);
    return { data: rows };
  });

  // ─── Unread count (cheap badge query) ───────────────────────────────
  f.get('/notifications/unread-count', async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.notifications)
      .where(and(actorRecipientCondition(req.actor!), isNull(schema.notifications.readAt)));
    return { count: rows[0]?.n ?? 0 };
  });

  // ─── Mark single as read ────────────────────────────────────────────
  f.patch('/notifications/:id/read', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.notifications).where(and(
      eq(schema.notifications.id, req.params.id),
      actorRecipientCondition(req.actor!),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Notification not found');
    if (rows[0]!.readAt) return rows[0];
    const [updated] = await db.update(schema.notifications)
      .set({ readAt: new Date() })
      .where(eq(schema.notifications.id, req.params.id))
      .returning();
    return updated;
  });

  // ─── Bulk mark-all-read ─────────────────────────────────────────────
  f.post('/notifications/mark-all-read', async (req, reply) => {
    requireAnyAuth(req, reply);
    const result = await db.update(schema.notifications)
      .set({ readAt: new Date() })
      .where(and(actorRecipientCondition(req.actor!), isNull(schema.notifications.readAt)))
      .returning({ id: schema.notifications.id });
    return { markedCount: result.length };
  });
}
