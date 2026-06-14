/**
 * Dismissed-provider-contacts routes — per-agent sync blocklist.
 *
 *   GET    /dismissed?provider=gmail            list dismissed provider IDs for current agent
 *   POST   /dismissed                           add one (idempotent)
 *   POST   /dismissed/bulk                      add many (idempotent) — used for migrating localStorage
 *   DELETE /dismissed                           remove one (restore)
 *
 * Tenant scoping: all rows are filtered by (orgId, agentId) from req.scope.
 * No cross-agent visibility — each agent has their own private blocklist.
 *
 * Idempotency: inserts use ON CONFLICT DO NOTHING against the
 * (agent_id, provider, provider_id) unique constraint, so re-dismissing a
 * record is safe and cheap.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

const PROVIDERS = ['gmail', 'microsoft365'] as const;

const ListQuery = z.object({
  provider: z.enum(PROVIDERS).optional(),
});

const AddBody = z.object({
  provider:   z.enum(PROVIDERS),
  providerId: z.string().min(1).max(500),
});

const BulkBody = z.object({
  provider:    z.enum(PROVIDERS),
  providerIds: z.array(z.string().min(1).max(500)).min(1).max(5000),
});

const RemoveBody = z.object({
  provider:   z.enum(PROVIDERS),
  providerId: z.string().min(1).max(500),
});

// Bounded membership test. Cap matches the provider page size ceiling (the
// sync pull is paginated to ~100), with generous headroom — a request never
// carries an agent's whole dismissal history, only the current page's IDs.
const CheckBody = z.object({
  provider:    z.enum(PROVIDERS),
  providerIds: z.array(z.string().min(1).max(500)).max(2000),
});

export async function dismissedRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ───────────────────────────────────────────────────────────────
  // Returns just the provider IDs (the only thing the frontend's filter
  // logic needs). Keeps payload small for agents with thousands of dismissals.
  f.get('/dismissed', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { provider } = req.query;
    const where = provider
      ? and(
          eq(schema.dismissedProviderContacts.orgId, orgId),
          eq(schema.dismissedProviderContacts.agentId, agentId),
          eq(schema.dismissedProviderContacts.provider, provider),
        )
      : and(
          eq(schema.dismissedProviderContacts.orgId, orgId),
          eq(schema.dismissedProviderContacts.agentId, agentId),
        );
    const rows = await db
      .select({ provider: schema.dismissedProviderContacts.provider, providerId: schema.dismissedProviderContacts.providerId })
      .from(schema.dismissedProviderContacts)
      .where(where);
    return { data: rows };
  });

  // ─── Check (bounded membership test) ────────────────────────────────────
  // The scalable hot path for the per-sync filter: the client sends only the
  // current pull page's provider IDs (~100) and gets back the subset that are
  // dismissed. The lookup is an index-backed `provider_id = ANY($ids)` against
  // the unique (agent_id, provider, provider_id) key, so per-request work is
  // bounded by the page size — never by the agent's lifetime dismissal count.
  // Prefer this over GET /dismissed (whole-list) for the sync filter.
  f.post('/dismissed/check', { schema: { body: CheckBody } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { provider, providerIds } = req.body;
    if (providerIds.length === 0) return { dismissed: [] };
    const uniqueIds = [...new Set(providerIds)];
    const rows = await db
      .select({ providerId: schema.dismissedProviderContacts.providerId })
      .from(schema.dismissedProviderContacts)
      .where(and(
        eq(schema.dismissedProviderContacts.orgId, orgId),
        eq(schema.dismissedProviderContacts.agentId, agentId),
        eq(schema.dismissedProviderContacts.provider, provider),
        inArray(schema.dismissedProviderContacts.providerId, uniqueIds),
      ));
    return { dismissed: rows.map((r) => r.providerId) };
  });

  // ─── Add one (idempotent) ───────────────────────────────────────────────
  f.post('/dismissed', { schema: { body: AddBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { provider, providerId } = req.body;

    // ON CONFLICT DO NOTHING against the unique (agent_id, provider, provider_id) key.
    // Drizzle's onConflictDoNothing supports this cleanly.
    const inserted = await db
      .insert(schema.dismissedProviderContacts)
      .values({ orgId, agentId, provider, providerId })
      .onConflictDoNothing({ target: [
        schema.dismissedProviderContacts.agentId,
        schema.dismissedProviderContacts.provider,
        schema.dismissedProviderContacts.providerId,
      ] })
      .returning();

    // Only audit on actual insert (not on duplicate no-op) to keep the audit
    // log signal-rich — dismissing the same record twice isn't noteworthy.
    if (inserted.length > 0) {
      await recordAudit({ request: req, action: 'other', entityType: 'sync', metadata: { event: 'dismiss', provider, providerId } });
    }
    return reply.code(201).send({ ok: true, inserted: inserted.length });
  });

  // ─── Bulk add (idempotent) ──────────────────────────────────────────────
  // One-shot migration path for clients holding a localStorage set.
  f.post('/dismissed/bulk', { schema: { body: BulkBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { provider, providerIds } = req.body;
    if (providerIds.length === 0) return { ok: true, inserted: 0 };

    // Dedup the input so we don't waste insert attempts.
    const uniqueIds = [...new Set(providerIds)];
    const rows = uniqueIds.map(providerId => ({ orgId, agentId, provider, providerId }));

    const inserted = await db
      .insert(schema.dismissedProviderContacts)
      .values(rows)
      .onConflictDoNothing({ target: [
        schema.dismissedProviderContacts.agentId,
        schema.dismissedProviderContacts.provider,
        schema.dismissedProviderContacts.providerId,
      ] })
      .returning();

    if (inserted.length > 0) {
      await recordAudit({
        request: req, action: 'other', entityType: 'sync',
        metadata: { event: 'dismiss-bulk', provider, count: inserted.length, requested: uniqueIds.length },
      });
    }
    return reply.code(201).send({ ok: true, inserted: inserted.length, requested: uniqueIds.length });
  });

  // ─── Remove (restore) ───────────────────────────────────────────────────
  // Body-based to avoid percent-encoding provider IDs (Google's people/c123
  // contains a slash). Returns 204 even if nothing matched — restore is
  // idempotent from the client's perspective.
  f.delete('/dismissed', { schema: { body: RemoveBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { provider, providerId } = req.body;

    const deleted = await db
      .delete(schema.dismissedProviderContacts)
      .where(and(
        eq(schema.dismissedProviderContacts.orgId, orgId),
        eq(schema.dismissedProviderContacts.agentId, agentId),
        eq(schema.dismissedProviderContacts.provider, provider),
        eq(schema.dismissedProviderContacts.providerId, providerId),
      ))
      .returning();

    if (deleted.length > 0) {
      await recordAudit({ request: req, action: 'other', entityType: 'sync', metadata: { event: 'restore', provider, providerId } });
    }
    return reply.code(204).send();
  });
}
