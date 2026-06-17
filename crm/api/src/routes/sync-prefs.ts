/**
 * User sync preferences — durable server-side storage for per-user sync
 * settings that were previously localStorage-only (lost on device change).
 * Both agents and brokers are app_user rows; preferences are user-scoped.
 *
 *   GET  /sync-prefs   return the current preferences for this user
 *   PUT  /sync-prefs   upsert one or more preference fields
 *
 * Tenant scoping: all reads/writes are filtered by (orgId, userId) from
 * req.scope — users can only read/write their own preferences.
 *
 * The row is created on first PUT (upsert). GET returns null fields until
 * the user has made a decision (null = undecided, same semantics as the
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
  // Returns null fields when no preference row exists yet (user hasn't
  // decided). Callers treat null the same as the prior localStorage null.
  f.get('/sync-prefs', async (req) => {
    const { orgId, agentId: userId } = req.scope;
    const rows = await db
      .select({ contactPushOptIn: schema.userSyncPrefs.contactPushOptIn })
      .from(schema.userSyncPrefs)
      .where(and(
        eq(schema.userSyncPrefs.orgId, orgId),
        eq(schema.userSyncPrefs.userId, userId),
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
    const { orgId, agentId: userId } = req.scope;
    const { contactPushOptIn } = req.body;

    await db
      .insert(schema.userSyncPrefs)
      .values({
        orgId,
        userId,
        ...(contactPushOptIn !== undefined ? { contactPushOptIn } : {}),
      })
      .onConflictDoUpdate({
        target: schema.userSyncPrefs.userId,
        set: {
          ...(contactPushOptIn !== undefined ? { contactPushOptIn } : {}),
          updatedAt: new Date(),
        },
      });

    return reply.code(200).send({ ok: true });
  });
}
