/**
 * Contact sync-token routes — per-agent People API syncToken storage.
 *
 *   GET    /sync-token?provider=gmail   get the stored token for this agent+provider
 *   PUT    /sync-token                  upsert a new token after a successful pull
 *
 * Purpose: enables incremental People API pulls (only contacts changed since
 * last sync) instead of full-pulling 100 contacts every time the Sync view opens.
 *
 * Tenant scoping: all rows are filtered by (orgId, agentId) from req.scope.
 * The syncToken is opaque — the server stores and returns it; the client passes
 * it to the provider's fetchContacts call.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';

const PROVIDERS = ['gmail', 'microsoft365'] as const;

const GetQuery = z.object({
  provider: z.enum(PROVIDERS),
});

const UpsertBody = z.object({
  provider:   z.enum(PROVIDERS),
  syncToken:  z.string().min(1).max(2000),
  syncedAt:   z.string().datetime().optional(),
});

export async function syncTokenRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── Get stored syncToken ───────────────────────────────────────────────────
  f.get('/sync-token', { schema: { querystring: GetQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { provider } = req.query;
    const rows = await db
      .select({
        syncToken: schema.contactSyncTokens.syncToken,
        syncedAt:  schema.contactSyncTokens.syncedAt,
      })
      .from(schema.contactSyncTokens)
      .where(and(
        eq(schema.contactSyncTokens.orgId, orgId),
        eq(schema.contactSyncTokens.agentId, agentId),
        eq(schema.contactSyncTokens.provider, provider),
      ))
      .limit(1);
    return { data: rows[0] ?? null };
  });

  // ─── Upsert syncToken ───────────────────────────────────────────────────────
  // Called after every successful pull to persist the token returned by the
  // People API. ON CONFLICT updates the existing row in-place.
  f.put('/sync-token', { schema: { body: UpsertBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { provider, syncToken, syncedAt } = req.body;

    await db
      .insert(schema.contactSyncTokens)
      .values({
        orgId,
        agentId,
        provider,
        syncToken,
        syncedAt: syncedAt ? new Date(syncedAt) : new Date(),
      })
      .onConflictDoUpdate({
        target: [
          schema.contactSyncTokens.agentId,
          schema.contactSyncTokens.provider,
        ],
        set: {
          syncToken,
          syncedAt: syncedAt ? new Date(syncedAt) : new Date(),
        },
      });

    return reply.code(200).send({ ok: true });
  });
}
