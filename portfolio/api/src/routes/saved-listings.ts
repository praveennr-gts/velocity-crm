/**
 * saved_listings routes.
 *
 *   GET    /saved-listings?account_id=...   List saved listings for an account
 *   GET    /saved-listings/:id              Single saved listing
 *   POST   /saved-listings                  Create — visitor or agent
 *                                           (re-saving an existing listing
 *                                           returns the existing row, status
 *                                           untouched. Use PATCH to change status.)
 *   PATCH  /saved-listings/:id              Update status, notes
 *   DELETE /saved-listings/:id              Soft-delete (rare; usually status='Not Interested')
 *
 * Status values (matches CRM PFLIO_CFG plus 'Not Interested'):
 *   Suggested | Interested | Go Tour | Toured | Contracted | Not Interested
 *
 * NOTE: this table stores ONLY a listing_id (MLS reference). Actual listing
 * details (price, photos, address, beds, baths) live in ElasticSearch and are
 * fetched on display by the website / CRM tab.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAnyAuth } from '../lib/auth.js';
import { canActorAccessAccount } from '../lib/account-access.js';

const IdParams = z.object({ id: z.string().uuid() });

const STATUSES = ['Suggested', 'Interested', 'Go Tour', 'Toured', 'Contracted', 'Not Interested'] as const;

const CreateBody = z.object({
  accountId: z.string().uuid(),
  listingId: z.string().min(1).max(255),                  // MLS provider id
  status:    z.enum(STATUSES).optional(),                  // defaults differ by source
  notes:     z.string().max(5000).optional(),
});
const UpdateBody = z.object({
  status: z.enum(STATUSES).optional(),
  notes:  z.string().max(5000).nullish(),
});
const ListQuery = z.object({
  accountId: z.string().uuid(),
  status:    z.enum(STATUSES).optional(),                  // optional filter
});

export async function savedListingsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ───────────────────────────────────────────────────────────
  f.get('/saved-listings', { schema: { querystring: ListQuery } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessAccount(req, req.query.accountId))) {
      return reply.notFound('Account not found');
    }
    const conditions = [
      eq(schema.savedListings.accountId, req.query.accountId),
      isNull(schema.savedListings.deletedAt),
    ];
    if (req.query.status) conditions.push(eq(schema.savedListings.status, req.query.status));
    const rows = await db.select().from(schema.savedListings)
      .where(and(...conditions))
      .orderBy(desc(schema.savedListings.statusChangedAt));
    return { data: rows };
  });

  // ─── Get one ────────────────────────────────────────────────────────
  f.get('/saved-listings/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.savedListings).where(and(
      eq(schema.savedListings.id, req.params.id),
      isNull(schema.savedListings.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Saved listing not found');
    if (!(await canActorAccessAccount(req, rows[0]!.accountId))) {
      return reply.notFound('Saved listing not found');
    }
    return rows[0];
  });

  // ─── Create / re-save ───────────────────────────────────────────────
  // If a (account_id, listing_id) row already exists, return it without
  // changing status. The caller should PATCH if they want a status update.
  f.post('/saved-listings', { schema: { body: CreateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const body = req.body;
    if (!(await canActorAccessAccount(req, body.accountId))) {
      return reply.notFound('Account not found');
    }

    const existing = await db.select().from(schema.savedListings).where(and(
      eq(schema.savedListings.accountId, body.accountId),
      eq(schema.savedListings.listingId, body.listingId),
      isNull(schema.savedListings.deletedAt),
    )).limit(1);
    if (existing.length > 0) return existing[0];

    const actor = req.actor!;
    const isAgent = actor.type === 'agent';
    // Default status: agent-driven create → 'Suggested', visitor-driven → 'Interested'
    const defaultStatus = isAgent ? 'Suggested' : 'Interested';
    const status = body.status ?? defaultStatus;

    const [created] = await db.insert(schema.savedListings).values({
      accountId:               body.accountId,
      listingId:               body.listingId,
      status,
      notes:                   body.notes ?? null,
      createdByUserId:         actor.type === 'visitor' ? actor.userId  : null,
      createdByAgentId:        actor.type === 'agent'   ? actor.agentId : null,
      source:                  isAgent ? 'agent_suggestion' : 'visitor',
      statusChangedByUserId:   actor.type === 'visitor' ? actor.userId  : null,
      statusChangedByAgentId:  actor.type === 'agent'   ? actor.agentId : null,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');
    return reply.code(201).send(created);
  });

  // ─── Update — typically a status transition ─────────────────────────
  f.patch('/saved-listings/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.savedListings).where(and(
      eq(schema.savedListings.id, req.params.id),
      isNull(schema.savedListings.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Saved listing not found');
    if (!(await canActorAccessAccount(req, rows[0]!.accountId))) {
      return reply.notFound('Saved listing not found');
    }

    const actor = req.actor!;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body.notes !== undefined) patch.notes = req.body.notes;
    if (req.body.status !== undefined && req.body.status !== rows[0]!.status) {
      // Status changed — record the transition.
      patch.status = req.body.status;
      patch.statusChangedAt = new Date();
      patch.statusChangedByUserId  = actor.type === 'visitor' ? actor.userId  : null;
      patch.statusChangedByAgentId = actor.type === 'agent'   ? actor.agentId : null;
    }
    const [updated] = await db.update(schema.savedListings)
      .set(patch)
      .where(eq(schema.savedListings.id, req.params.id))
      .returning();
    return updated;
  });

  // ─── Soft-delete ────────────────────────────────────────────────────
  // Rare path. Most "removes" should be a status transition to 'Not Interested'
  // so the agent sees the negative signal. This endpoint exists for cases
  // where the row truly should disappear (e.g. user data deletion request).
  f.delete('/saved-listings/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select({ id: schema.savedListings.id, accountId: schema.savedListings.accountId })
      .from(schema.savedListings).where(and(
        eq(schema.savedListings.id, req.params.id),
        isNull(schema.savedListings.deletedAt),
      )).limit(1);
    if (rows.length === 0) return reply.notFound('Saved listing not found');
    if (!(await canActorAccessAccount(req, rows[0]!.accountId))) {
      return reply.notFound('Saved listing not found');
    }
    await db.update(schema.savedListings)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.savedListings.id, req.params.id));
    return reply.code(204).send();
  });
}
