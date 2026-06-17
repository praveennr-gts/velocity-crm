/**
 * Agent sync preferences — durable server-side storage for per-agent sync
 * settings that were previously localStorage-only (lost on device change).
 *
 *   GET  /sync-prefs   return the current preferences for this agent
 *   PUT  /sync-prefs   upsert one or more preference fields
 *
 * Tenant scoping: all reads/writes are filtered by (orgId, agentId) from
 * req.scope — agents can only read/write their own preferences.
 *
 * The row is created on first PUT (upsert). GET returns null fields until
 * the agent has made a decision (null = undecided, same semantics as the
 * prior localStorage null).
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';

const PutBody = z.object({
  contactPushOptIn: z.boolean().nullable().optional(),
});

export async function syncPrefsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── Get ────────────────────────────────────────────────────────────────
  // Returns null fields when no preference row exists yet (agent hasn't
  // decided). Callers treat null the same as the prior localStorage null.
  f.get('/sync-prefs', async (req) => {
    const { orgId, agentId } = req.scope;
    const rows = await db
      .select({ contactPushOptIn: schema.agentSyncPrefs.contactPushOptIn })
      .from(schema.agentSyncPrefs)
      .where(and(
        eq(schema.agentSyncPrefs.orgId, orgId),
        eq(schema.agentSyncPrefs.agentId, agentId),
      ))
      .limit(1);
    return {
      contactPushOptIn: rows[0]?.contactPushOptIn ?? null,
    };
  });

  // ─── Upsert ─────────────────────────────────────────────────────────────
  // Creates the row on first call; updates it on subsequent calls. Only the
  // fields present in the body are written — omitted fields are not touched.
  f.put('/sync-prefs', { schema: { body: PutBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { contactPushOptIn } = req.body;

    await db
      .insert(schema.agentSyncPrefs)
      .values({
        orgId,
        agentId,
        ...(contactPushOptIn !== undefined ? { contactPushOptIn } : {}),
      })
      .onConflictDoUpdate({
        target: schema.agentSyncPrefs.agentId,
        set: {
          ...(contactPushOptIn !== undefined ? { contactPushOptIn } : {}),
          updatedAt: new Date(),
        },
      });

    return reply.code(200).send({ ok: true });
  });
}
