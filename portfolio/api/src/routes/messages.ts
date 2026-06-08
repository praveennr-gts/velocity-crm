/**
 * Portfolio messages — visitor ↔ agent chat.
 *
 *   GET    /messages?idUser=N&listingId=X   Thread for a listing (X = ES listing ID)
 *   GET    /messages?idUser=N&listingId=direct  Direct thread (no listing)
 *   GET    /messages?idUser=N               All threads for a user
 *   POST   /messages                        Send a message
 *   PATCH  /messages/:id/read               Mark as read (other party only)
 *   DELETE /messages/:id                    Delete (sender only)
 *
 * Response shape matches ApiMsg (ListingChatPanel.tsx:8-15):
 *   { id: string, body, createdAt, listingId: string|null,
 *     authorAgentId: string|null, authorUserId: string|null }
 *
 * POST body accepts listingId (ES string | null). "direct" thread uses null.
 * API resolves idSavedEntry from call_string internally (Option A).
 * Response echoes the original listingId string so the frontend can group threads.
 *
 * Replaces: listing-messages.ts
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAnyAuth } from '../lib/auth.js';
import { canActorAccessUser } from '../lib/user-access.js';
import { logCrmChatActivity } from '../lib/crm-bridge.js';

const IdParams  = z.object({ id: z.coerce.number().int().positive() });

const ListQuery = z.object({
  idUser:    z.coerce.number().int().positive(),
  // listingId: ES listing ID string, "direct" sentinel (= NULL thread), or omitted (all threads)
  listingId: z.string().min(1).optional(),
});

const CreateBody = z.object({
  idUser:    z.number().int().positive(),
  // listingId: ES listing ID string or null for a direct (no-listing) thread.
  listingId: z.string().min(1).max(255).nullable().optional(),
  body:      z.string().min(1).max(10000),
});

// Map a db message row to the ApiMsg shape the frontend expects.
// authorAgentId/authorUserId derive from senderType; listingId is echoed
// from the joined saved_entries.call_string (null for direct threads).
function toApiMsg(row: {
  id: number; body: string; createdAt: Date | string;
  senderType: string; senderId: string; idUser: number;
  idSavedEntry: number | null; callString: string | null;
}) {
  return {
    id:            String(row.id),
    body:          row.body,
    createdAt:     row.createdAt instanceof Date
                     ? row.createdAt.toISOString()
                     : String(row.createdAt),
    listingId:     row.callString ?? null,
    authorAgentId: row.senderType === 'agent'   ? row.senderId : null,
    authorUserId:  row.senderType === 'visitor' ? String(row.idUser) : null,
  };
}

// Resolve idSavedEntry from an ES listing ID string for a specific user.
// Returns null for direct threads (listingId null or "direct").
async function resolveIdSavedEntry(idUser: number, listingId: string | null | undefined): Promise<number | null> {
  if (!listingId || listingId === 'direct') return null;
  const rows = await db.select({ id: schema.savedEntries.id })
    .from(schema.savedEntries)
    .where(and(
      eq(schema.savedEntries.idUser, idUser),
      eq(schema.savedEntries.callString, listingId),
      eq(schema.savedEntries.markToDelete, false),
    )).limit(1);
  return rows[0]?.id ?? null;
}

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

    // Build filter conditions
    const conditions: ReturnType<typeof eq>[] = [
      eq(schema.messages.idUser, req.query.idUser) as any,
    ];

    if (req.query.listingId === 'direct') {
      conditions.push(isNull(schema.messages.idSavedEntry) as any);
    } else if (req.query.listingId) {
      const idSavedEntry = await resolveIdSavedEntry(req.query.idUser, req.query.listingId);
      if (idSavedEntry === null) {
        // No saved entry for this listing + user — return empty thread
        return { data: [] };
      }
      conditions.push(eq(schema.messages.idSavedEntry!, idSavedEntry) as any);
    }

    // Join saved_entries to get the callString (listingId) for the response
    const rows = await db
      .select({
        id:           schema.messages.id,
        body:         schema.messages.body,
        createdAt:    schema.messages.createdAt,
        senderType:   schema.messages.senderType,
        senderId:     schema.messages.senderId,
        idUser:       schema.messages.idUser,
        idSavedEntry: schema.messages.idSavedEntry,
        callString:   schema.savedEntries.callString,
      })
      .from(schema.messages)
      .leftJoin(schema.savedEntries, eq(schema.messages.idSavedEntry, schema.savedEntries.id))
      .where(and(...conditions))
      .orderBy(asc(schema.messages.createdAt));

    return { data: rows.map(toApiMsg) };
  });

  // ─── Send ────────────────────────────────────────────────────────────────
  f.post('/messages', { schema: { body: CreateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessUser(req, req.body.idUser))) {
      return reply.notFound('User not found');
    }
    const actor = req.actor!;

    const userRows = await db.select().from(schema.users)
      .where(eq(schema.users.idUser, req.body.idUser)).limit(1);
    if (userRows.length === 0) return reply.notFound('User not found');
    const user = userRows[0]!;

    // Resolve idSavedEntry from the ES listing ID string
    const idSavedEntry = await resolveIdSavedEntry(req.body.idUser, req.body.listingId);

    const [created] = await db.insert(schema.messages).values({
      idClient:     user.idClient,
      idWebsite:    user.idWebsite,
      idUser:       req.body.idUser,
      idSavedEntry: idSavedEntry,
      senderType:   actor.type === 'agent' ? 'agent' : 'visitor',
      senderId:     actor.type === 'agent' ? actor.agentId : String(req.body.idUser),
      body:         req.body.body,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');

    // Bridge to CRM activity timeline — fire-and-forget
    void (async () => {
      try {
        const visitorEmail = readEmail(user);
        if (!visitorEmail) return;
        await logCrmChatActivity({
          visitorEmail,
          listingId:  req.body.listingId ?? null,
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

    // Return ApiMsg shape — echo the original listingId string
    return reply.code(201).send(toApiMsg({
      ...created,
      callString: req.body.listingId ?? null,
    }));
  });

  // ─── Mark read ───────────────────────────────────────────────────────────
  f.patch('/messages/:id/read', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select({
      id:          schema.messages.id,
      idUser:      schema.messages.idUser,
      senderType:  schema.messages.senderType,
      senderId:    schema.messages.senderId,
      readAt:      schema.messages.readAt,
      idSavedEntry:schema.messages.idSavedEntry,
      callString:  schema.savedEntries.callString,
      body:        schema.messages.body,
      createdAt:   schema.messages.createdAt,
    })
    .from(schema.messages)
    .leftJoin(schema.savedEntries, eq(schema.messages.idSavedEntry, schema.savedEntries.id))
    .where(eq(schema.messages.id, req.params.id)).limit(1);

    if (rows.length === 0) return reply.notFound('Message not found');
    if (!(await canActorAccessUser(req, rows[0]!.idUser))) {
      return reply.notFound('Message not found');
    }
    const msg   = rows[0]!;
    const actor = req.actor!;
    const isSender =
      (actor.type === 'visitor' && msg.senderType === 'visitor') ||
      (actor.type === 'agent'   && msg.senderType === 'agent');
    if (isSender || msg.readAt) return toApiMsg({ ...msg, idUser: msg.idUser });

    const [updated] = await db.update(schema.messages)
      .set({ readAt: new Date() })
      .where(eq(schema.messages.id, req.params.id))
      .returning();
    return toApiMsg({ ...updated!, callString: msg.callString ?? null });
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
