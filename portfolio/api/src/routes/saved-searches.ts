/**
 * saved_searches routes.
 *
 *   GET    /saved-searches?account_id=...   List searches for an account
 *   GET    /saved-searches/:id              Single search
 *   POST   /saved-searches                  Create — visitor or agent (source attribution)
 *   PATCH  /saved-searches/:id              Update name / criteria / alert_frequency / archive
 *   DELETE /saved-searches/:id              Soft-delete
 *
 * Both visitors and agents can call these — auth+ownership enforced via
 * account_id and canActorAccessAccount. The created_by_user_id /
 * created_by_agent_id columns capture who originated each search; the
 * `source` column distinguishes 'visitor' from 'agent_suggestion'.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAnyAuth } from '../lib/auth.js';
import { canActorAccessAccount } from '../lib/account-access.js';

const IdParams = z.object({ id: z.string().uuid() });

const ALERT_FREQUENCIES = ['instant', 'daily', 'weekly', 'off'] as const;

const SearchBody = z.object({
  accountId:       z.string().uuid(),
  name:            z.string().min(1).max(255),
  criteria:        z.record(z.any()),                // free-form filter object
  alertFrequency:  z.enum(ALERT_FREQUENCIES).optional(),
});
const CreateBody = SearchBody;
const UpdateBody = z.object({
  name:            z.string().min(1).max(255).optional(),
  criteria:        z.record(z.any()).optional(),
  alertFrequency:  z.enum(ALERT_FREQUENCIES).optional(),
  archived:        z.boolean().optional(),           // true => set archived_at; false => clear
});
const ListQuery = z.object({
  accountId: z.string().uuid(),
  includeArchived: z.coerce.boolean().default(false),
});

export async function savedSearchesRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ───────────────────────────────────────────────────────────
  f.get('/saved-searches', { schema: { querystring: ListQuery } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessAccount(req, req.query.accountId))) {
      return reply.notFound('Account not found');
    }
    const conditions = [
      eq(schema.savedSearches.accountId, req.query.accountId),
      isNull(schema.savedSearches.deletedAt),
    ];
    if (!req.query.includeArchived) conditions.push(isNull(schema.savedSearches.archivedAt));
    const rows = await db.select().from(schema.savedSearches)
      .where(and(...conditions))
      .orderBy(desc(schema.savedSearches.createdAt));
    return { data: rows };
  });

  // ─── Get one ────────────────────────────────────────────────────────
  f.get('/saved-searches/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.savedSearches).where(and(
      eq(schema.savedSearches.id, req.params.id),
      isNull(schema.savedSearches.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Search not found');
    if (!(await canActorAccessAccount(req, rows[0]!.accountId))) {
      return reply.notFound('Search not found');
    }
    return rows[0];
  });

  // ─── Create ─────────────────────────────────────────────────────────
  f.post('/saved-searches', { schema: { body: CreateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const body = req.body;
    if (!(await canActorAccessAccount(req, body.accountId))) {
      return reply.notFound('Account not found');
    }
    const actor = req.actor!;
    const isAgent = actor.type === 'agent';
    const [created] = await db.insert(schema.savedSearches).values({
      accountId:        body.accountId,
      name:             body.name,
      criteria:         body.criteria,
      alertFrequency:   body.alertFrequency ?? 'off',
      createdByUserId:  actor.type === 'visitor' ? actor.userId  : null,
      createdByAgentId: actor.type === 'agent'   ? actor.agentId : null,
      source:           isAgent ? 'agent_suggestion' : 'visitor',
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');
    return reply.code(201).send(created);
  });

  // ─── Update ─────────────────────────────────────────────────────────
  f.patch('/saved-searches/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.savedSearches).where(and(
      eq(schema.savedSearches.id, req.params.id),
      isNull(schema.savedSearches.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Search not found');
    if (!(await canActorAccessAccount(req, rows[0]!.accountId))) {
      return reply.notFound('Search not found');
    }
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body.name !== undefined) patch.name = req.body.name;
    if (req.body.criteria !== undefined) patch.criteria = req.body.criteria;
    if (req.body.alertFrequency !== undefined) patch.alertFrequency = req.body.alertFrequency;
    if (req.body.archived === true) patch.archivedAt = new Date();
    if (req.body.archived === false) patch.archivedAt = null;
    const [updated] = await db.update(schema.savedSearches)
      .set(patch)
      .where(eq(schema.savedSearches.id, req.params.id))
      .returning();
    return updated;
  });

  // ─── Soft-delete ────────────────────────────────────────────────────
  f.delete('/saved-searches/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select({ id: schema.savedSearches.id, accountId: schema.savedSearches.accountId })
      .from(schema.savedSearches).where(and(
        eq(schema.savedSearches.id, req.params.id),
        isNull(schema.savedSearches.deletedAt),
      )).limit(1);
    if (rows.length === 0) return reply.notFound('Search not found');
    if (!(await canActorAccessAccount(req, rows[0]!.accountId))) {
      return reply.notFound('Search not found');
    }
    await db.update(schema.savedSearches)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.savedSearches.id, req.params.id));
    return reply.code(204).send();
  });
}
