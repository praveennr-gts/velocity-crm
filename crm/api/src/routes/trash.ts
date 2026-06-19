/**
 * Recycle Bin routes — soft-deleted contacts and individually-deleted
 * sub-people (group members). See docs/RECYCLE_BIN.md.
 *
 *   GET    /contacts/trash              list soft-deleted contacts + individually
 *                                       deleted people (30-day retention window)
 *   POST   /contacts/:id/restore        un-delete + un-dismiss; logs Restored activity
 *   DELETE /contacts/:id/permanent      hard-delete (guard: must already be soft-deleted)
 *   POST   /people/:id/restore          restore an individually-deleted group member
 *   DELETE /people/:id/permanent        hard-delete a soft-deleted group member
 *
 * All endpoints are multi-tenant scoped (orgId, agentId) via request.scope.
 * Permanent deletes are idempotent — 204 even when the row is already gone.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, count, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { esDelete } from '../lib/es-contacts.js';

const IdParams   = z.object({ id: z.string().uuid() });
const TrashQuery = z.object({
  from: z.coerce.number().int().nonnegative().default(0),
  to:   z.coerce.number().int().positive().max(500).default(50),
});

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function trashRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── GET /contacts/trash ──────────────────────────────────────────────
  // Returns soft-deleted contacts (paged by from/to) PLUS any individually-
  // deleted sub-people (group members whose parent contact is still live).
  // People items carry kind:'person', parentId, parentName so the UI can
  // display "from <Group>" and route Restore/Delete to the right endpoint.
  f.get('/contacts/trash', { schema: { querystring: TrashQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { from, to } = req.query;
    const size = Math.max(1, to - from);

    const [contacts, countRows, deletedPeople] = await Promise.all([
      db.select().from(schema.contacts)
        .where(and(
          eq(schema.contacts.orgId, orgId),
          eq(schema.contacts.agentId, agentId),
          isNotNull(schema.contacts.deletedAt),
        ))
        .orderBy(desc(schema.contacts.deletedAt))
        .limit(size).offset(from),

      db.select({ total: count() }).from(schema.contacts)
        .where(and(
          eq(schema.contacts.orgId, orgId),
          eq(schema.contacts.agentId, agentId),
          isNotNull(schema.contacts.deletedAt),
        )),

      // Individually-deleted sub-people (parent contact still live).
      // Not subject to the contacts page window — always return all.
      db.select({
        person:     schema.people,
        parentId:   schema.contacts.id,
        parentName: schema.contacts.name,
      })
        .from(schema.people)
        .innerJoin(schema.contacts, eq(schema.people.contactId, schema.contacts.id))
        .where(and(
          eq(schema.contacts.orgId, orgId),
          eq(schema.contacts.agentId, agentId),
          isNotNull(schema.people.deletedAt),
          isNull(schema.contacts.deletedAt),
        ))
        .orderBy(desc(schema.people.deletedAt)),
    ]);

    const personItems = deletedPeople.map(({ person, parentId, parentName }) => ({
      ...person,
      kind:          'person' as const,
      deletedSource: 'crm' as const,
      parentId,
      parentName,
    }));

    const total = Number(countRows[0]?.total ?? 0) + personItems.length;
    return { items: [...contacts, ...personItems], total };
  });

  // ─── POST /contacts/:id/restore ───────────────────────────────────────
  // Clears deleted_at + deleted_source, removes contact from the dismissed
  // blocklist (by resourceName) so a previously-synced contact re-enters
  // the sync flow, then logs a Restored activity.
  f.post('/contacts/:id/restore', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const rows = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNotNull(schema.contacts.deletedAt),
    )).limit(1);

    if (!rows[0]) return reply.notFound('Contact not found or not in the Recycle Bin');

    const before = rows[0];
    const now    = new Date();

    await db.update(schema.contacts)
      .set({ deletedAt: null, deletedSource: null, updatedAt: now })
      .where(and(eq(schema.contacts.id, id), eq(schema.contacts.orgId, orgId)));

    // Un-dismiss so a synced contact can re-enter the provider sync flow.
    if (before.resourceName) {
      await db.delete(schema.dismissedProviderContacts).where(and(
        eq(schema.dismissedProviderContacts.orgId, orgId),
        eq(schema.dismissedProviderContacts.agentId, agentId),
        eq(schema.dismissedProviderContacts.providerId, before.resourceName),
      ));
    }

    // Log Restored activity so it surfaces in Last Action and the Activity tab.
    await db.insert(schema.activities).values({
      orgId,
      agentId,
      contactId: id,
      type:      'Task',
      subtype:   'Restored',
      status:    'completed',
      d:         todayIso(),
      source:    'crm',
    });

    await recordAudit({
      request: req, action: 'update', entityType: 'contact', entityId: id,
      before, after: { ...before, deletedAt: null, deletedSource: null },
    });

    const [restored] = await db.select().from(schema.contacts).where(eq(schema.contacts.id, id)).limit(1);
    return restored ?? before;
  });

  // ─── DELETE /contacts/:id/permanent ──────────────────────────────────
  // Hard-deletes a soft-deleted contact and (via DB FK cascade) its people,
  // notes, and activities. Guard: row must have deleted_at IS NOT NULL.
  // Idempotent — returns 204 even when the row is already gone.
  f.delete('/contacts/:id/permanent', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const rows = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNotNull(schema.contacts.deletedAt),
    )).limit(1);

    if (!rows[0]) return reply.code(204).send();

    await recordAudit({
      request: req, action: 'delete', entityType: 'contact', entityId: id,
      before: rows[0], metadata: { permanent: true },
    });

    await db.delete(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      isNotNull(schema.contacts.deletedAt),
    ));

    esDelete(id, req.log).catch(() => {});

    return reply.code(204).send();
  });

  // ─── POST /people/:id/restore ─────────────────────────────────────────
  // Restores a soft-deleted group member (people row). Verifies the parent
  // contact is still live; fails gracefully (404) if the parent was purged.
  f.post('/people/:id/restore', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const rows = await db.select({ person: schema.people })
      .from(schema.people)
      .innerJoin(schema.contacts, eq(schema.people.contactId, schema.contacts.id))
      .where(and(
        eq(schema.people.id, id),
        eq(schema.contacts.orgId, orgId),
        eq(schema.contacts.agentId, agentId),
        isNotNull(schema.people.deletedAt),
        isNull(schema.contacts.deletedAt),
      )).limit(1);

    if (!rows[0]) return reply.notFound('Person not found or parent contact no longer exists');

    const before = rows[0].person;
    await db.update(schema.people)
      .set({ deletedAt: null, updatedAt: new Date() })
      .where(eq(schema.people.id, id));

    await recordAudit({
      request: req, action: 'update', entityType: 'person', entityId: id,
      before, after: { ...before, deletedAt: null },
    });

    const [restored] = await db.select().from(schema.people).where(eq(schema.people.id, id)).limit(1);
    return restored ?? before;
  });

  // ─── DELETE /people/:id/permanent ────────────────────────────────────
  // Hard-deletes a soft-deleted group member. Idempotent.
  f.delete('/people/:id/permanent', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const rows = await db.select({ pid: schema.people.id })
      .from(schema.people)
      .innerJoin(schema.contacts, eq(schema.people.contactId, schema.contacts.id))
      .where(and(
        eq(schema.people.id, id),
        eq(schema.contacts.orgId, orgId),
        eq(schema.contacts.agentId, agentId),
        isNotNull(schema.people.deletedAt),
      )).limit(1);

    if (!rows[0]) return reply.code(204).send();

    const before = (await db.select().from(schema.people).where(eq(schema.people.id, id)).limit(1))[0];
    if (before) {
      await recordAudit({
        request: req, action: 'delete', entityType: 'person', entityId: id,
        before, metadata: { permanent: true },
      });
    }

    await db.delete(schema.people).where(and(
      eq(schema.people.id, id),
      isNotNull(schema.people.deletedAt),
    ));

    return reply.code(204).send();
  });
}
