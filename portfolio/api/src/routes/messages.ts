/**
 * Portfolio messages — visitor ↔ agent chat.
 *
 *   GET    /messages?idUser=...&idSavedEntry=...   List thread (asc by time)
 *   GET    /messages?idUser=...                    All messages for a user
 *   POST   /messages                               Send a message
 *   PATCH  /messages/:id/read                      Mark as read (other party only)
 *   DELETE /messages/:id                           Delete (author only; hard delete)
 *
 * On visitor message: the CRM bridge logs a Chat activity on the contact's
 * timeline (burst-collapsed at 30-min window). The NOTIFY trigger in
 * migration 0003 fires real-time SSE to connected agents.
 *
 * Replaces: listing-messages.ts
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';;
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAnyAuth } from '../lib/auth.js';
import { canActorAccessUser } from '../lib/user-access.js';
import { logCrmChatActivity } from '../lib/crm-bridge.js';

const IdParams  = z.object({ id: z.coerce.number().int().positive() });
const ListQuery = z.object({
  idUser:       z.coerce.number().int().positive(),
  idSavedEntry: z.coerce.number().int().positive().optional(),
});
const CreateBody = z.object({
  idUser:       z.number().int().positive(),
  idSavedEntry: z.number().int().positive().optional(),
  body:         z.string().min(1).max(10000),
});

function readEmail(user: { customProperties: string | null }): string | null {
  if (!user.customProperties) return null;
  try { return (JSON.parse(user.customProperties) as { email?: string }).email ?? null; }
  catch { return null; }
}

export async function messagesRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ────────────────────────────────────────────────────────────────
  f.get('/messages', { schema: { querystring: ListQuery } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessUser(req, req.query.idUser))) {
      return reply.notFound('User not found');
    }
    const conditions = [eq(schema.messages.idUser, req.query.idUser)];
    if (req.query.idSavedEntry !== undefined) {
      conditions.push(eq(schema.messages.idSavedEntry!, req.query.idSavedEntry));
    }
    const rows = await db.select().from(schema.messages)
      .where(and(...conditions))
      .orderBy(asc(schema.messages.createdAt));
    return { data: rows };
  });

  // ─── Send ────────────────────────────────────────────────────────────────
  f.post('/messages', { schema: { body: CreateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessUser(req, req.body.idUser))) {
      return reply.notFound('User not found');
    }
    const actor = req.actor!;

    // Get user row to resolve id_client / id_website + email for CRM bridge.
    const userRows = await db.select().from(schema.users)
      .where(eq(schema.users.idUser, req.body.idUser)).limit(1);
    if (userRows.length === 0) return reply.notFound('User not found');
    const user = userRows[0]!;

    // Resolve listing ID from the saved entry if provided (for CRM burst-collapse key).
    let listingId: string | null = null;
    if (req.body.idSavedEntry) {
      const entryRows = await db.select({ callString: schema.savedEntries.callString })
        .from(schema.savedEntries)
        .where(eq(schema.savedEntries.id, req.body.idSavedEntry)).limit(1);
      listingId = entryRows[0]?.callString ?? null;
    }

    const [created] = await db.insert(schema.messages).values({
      idClient:     user.idClient,
      idWebsite:    user.idWebsite,
      idUser:       req.body.idUser,
      idSavedEntry: req.body.idSavedEntry ?? null,
      senderType:   actor.type === 'agent' ? 'agent' : 'visitor',
      senderId:     actor.type === 'agent' ? actor.agentId : String(req.body.idUser),
      body:         req.body.body,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');

    // Bridge to CRM activity timeline — fire-and-forget.
    void (async () => {
      try {
        const visitorEmail = readEmail(user);
        if (!visitorEmail) return;
        await logCrmChatActivity({
          visitorEmail,
          listingId,
          direction:  actor.type === 'agent' ? 'outbound' : 'inbound',
          body:       created.body,
          messageId:  String(created.id),
          occurredAt: created.createdAt instanceof Date
            ? created.createdAt.toISOString()
            : String(created.createdAt),
        });
      } catch (err) {
        console.warn('[messages] CRM activity projection failed:', err instanceof Error ? err.message : err);
      }
    })();

    return reply.code(201).send(created);
  });

  // ─── Mark read ───────────────────────────────────────────────────────────
  // Only the OTHER party marks messages read (receipts track the recipient).
  f.patch('/messages/:id/read', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.messages)
      .where(eq(schema.messages.id, req.params.id)).limit(1);
    if (rows.length === 0) return reply.notFound('Message not found');
    if (!(await canActorAccessUser(req, rows[0]!.idUser))) {
      return reply.notFound('Message not found');
    }
    const msg   = rows[0]!;
    const actor = req.actor!;
    // If the caller IS the sender, this is a no-op.
    const isSender =
      (actor.type === 'visitor' && msg.senderType === 'visitor' && msg.senderId === String(msg.idUser)) ||
      (actor.type === 'agent'   && msg.senderType === 'agent');
    if (isSender || msg.readAt) return msg;
    const [updated] = await db.update(schema.messages)
      .set({ readAt: new Date() })
      .where(eq(schema.messages.id, req.params.id))
      .returning();
    return updated;
  });

  // ─── Delete ──────────────────────────────────────────────────────────────
  f.delete('/messages/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.messages)
      .where(eq(schema.messages.id, req.params.id)).limit(1);
    if (rows.length === 0) return reply.notFound('Message not found');
    if (!(await canActorAccessUser(req, rows[0]!.idUser))) {
      return reply.notFound('Message not found');
    }
    const msg   = rows[0]!;
    const actor = req.actor!;
    const isAuthor =
      (actor.type === 'visitor' && msg.senderType === 'visitor') ||
      (actor.type === 'agent'   && msg.senderType === 'agent');
    if (!isAuthor) return reply.forbidden('Only the sender can delete a message');
    await db.delete(schema.messages).where(eq(schema.messages.id, req.params.id));
    return reply.code(204).send();
  });
}
