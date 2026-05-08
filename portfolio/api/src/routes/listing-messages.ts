/**
 * listing_messages routes — per-listing comment threads (visitor ↔ agent).
 *
 *   GET    /listing-messages?account_id=...&listing_id=...   List thread (asc by time)
 *   GET    /listing-messages?account_id=...                  All messages for the account
 *                                                            (grouped client-side by listing_id)
 *   POST   /listing-messages                                 Send a message
 *   PATCH  /listing-messages/:id/read                        Mark as read by other party
 *   DELETE /listing-messages/:id                             Soft-delete (author only)
 *
 * One thread per (account_id, listing_id). The visitor adds comments on a
 * listing; the agent sees them in CRM and replies; visitor sees the reply on
 * next site visit (or via notification). author_user_id and author_agent_id
 * are XOR — exactly one is set per message.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAnyAuth } from '../lib/auth.js';
import { canActorAccessAccount } from '../lib/account-access.js';
import { logCrmChatActivity } from '../lib/crm-bridge.js';

const IdParams = z.object({ id: z.string().uuid() });

// listingId nullable: null/undefined = direct thread (no listing).
const CreateBody = z.object({
  accountId: z.string().uuid(),
  listingId: z.string().min(1).max(255).nullable().optional(),
  body:      z.string().min(1).max(10000),
});

// On the read side: omit listingId entirely → all threads for the account
// (visitor inbox view). listingId='direct' → direct thread only. Specific
// listing id → that listing's thread only.
const ListQuery = z.object({
  accountId: z.string().uuid(),
  listingId: z.string().min(1).max(255).optional(),  // 'direct' resolves to NULL filter
});

export async function listingMessagesRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ───────────────────────────────────────────────────────────
  f.get('/listing-messages', { schema: { querystring: ListQuery } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessAccount(req, req.query.accountId))) {
      return reply.notFound('Account not found');
    }
    const conditions = [
      eq(schema.listingMessages.accountId, req.query.accountId),
      isNull(schema.listingMessages.deletedAt),
    ];
    if (req.query.listingId === 'direct') {
      // Direct thread: rows with NULL listing_id.
      conditions.push(isNull(schema.listingMessages.listingId));
    } else if (req.query.listingId) {
      conditions.push(eq(schema.listingMessages.listingId, req.query.listingId));
    }
    const rows = await db.select().from(schema.listingMessages)
      .where(and(...conditions))
      .orderBy(asc(schema.listingMessages.createdAt));
    return { data: rows };
  });

  // ─── Send ───────────────────────────────────────────────────────────
  f.post('/listing-messages', { schema: { body: CreateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const body = req.body;
    if (!(await canActorAccessAccount(req, body.accountId))) {
      return reply.notFound('Account not found');
    }
    const actor = req.actor!;
    const [created] = await db.insert(schema.listingMessages).values({
      accountId:      body.accountId,
      // listingId omitted/null → direct thread (no listing context).
      listingId:      body.listingId ?? null,
      body:           body.body,
      authorUserId:   actor.type === 'visitor' ? actor.userId  : null,
      authorAgentId:  actor.type === 'agent'   ? actor.agentId : null,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');

    // ── Project to CRM activities timeline ─────────────────────────────
    // Both inbound (visitor) and outbound (agent) messages contribute to
    // the SAME contact's timeline (the visitor's CRM contact). We resolve
    // the visitor email via the account's primary user and let the bridge
    // handle CRM-side dedup + 30-min burst-collapse.
    //
    // Fire-and-forget on a separate microtask so a CRM hiccup never delays
    // the chat send response. The bridge already swallows its own errors.
    void (async () => {
      try {
        const accountRows = await db.select({ primaryUserId: schema.portfolioAccounts.primaryUserId })
          .from(schema.portfolioAccounts)
          .where(eq(schema.portfolioAccounts.id, body.accountId))
          .limit(1);
        const primaryUserId = accountRows[0]?.primaryUserId;
        if (!primaryUserId) return;
        const userRows = await db.select({ email: schema.portfolioUsers.email })
          .from(schema.portfolioUsers)
          .where(eq(schema.portfolioUsers.id, primaryUserId))
          .limit(1);
        const visitorEmail = userRows[0]?.email;
        if (!visitorEmail) return;
        await logCrmChatActivity({
          visitorEmail,
          listingId:  created.listingId,
          direction:  actor.type === 'agent' ? 'outbound' : 'inbound',
          body:       created.body,
          messageId:  created.id,
          occurredAt: created.createdAt instanceof Date
            ? created.createdAt.toISOString()
            : String(created.createdAt),
        });
      } catch (err) {
        console.warn('[listing-messages] activity projection failed:',
          err instanceof Error ? err.message : err);
      }
    })();

    return reply.code(201).send(created);
  });

  // ─── Mark read ──────────────────────────────────────────────────────
  // Only the OTHER party can mark a message read. (The author marking their
  // own message read is a no-op — read receipts track the recipient's view.)
  f.patch('/listing-messages/:id/read', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.listingMessages).where(and(
      eq(schema.listingMessages.id, req.params.id),
      isNull(schema.listingMessages.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Message not found');
    if (!(await canActorAccessAccount(req, rows[0]!.accountId))) {
      return reply.notFound('Message not found');
    }
    const message = rows[0]!;
    const actor = req.actor!;

    // If the actor is the author, this is a no-op (return as-is).
    const isAuthor =
      (actor.type === 'visitor' && message.authorUserId === actor.userId) ||
      (actor.type === 'agent'   && message.authorAgentId === actor.agentId);
    if (isAuthor) return message;

    if (message.readAt) return message;  // already read

    const [updated] = await db.update(schema.listingMessages)
      .set({ readAt: new Date() })
      .where(eq(schema.listingMessages.id, req.params.id))
      .returning();
    return updated;
  });

  // ─── Soft-delete (author only) ──────────────────────────────────────
  f.delete('/listing-messages/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.listingMessages).where(and(
      eq(schema.listingMessages.id, req.params.id),
      isNull(schema.listingMessages.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Message not found');
    if (!(await canActorAccessAccount(req, rows[0]!.accountId))) {
      return reply.notFound('Message not found');
    }
    const message = rows[0]!;
    const actor = req.actor!;
    const isAuthor =
      (actor.type === 'visitor' && message.authorUserId === actor.userId) ||
      (actor.type === 'agent'   && message.authorAgentId === actor.agentId);
    if (!isAuthor) return reply.forbidden('Only the message author can delete it');

    await db.update(schema.listingMessages)
      .set({ deletedAt: new Date() })
      .where(eq(schema.listingMessages.id, req.params.id));
    return reply.code(204).send();
  });
}
