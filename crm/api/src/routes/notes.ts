/**
 * Contact notes routes — nested under /contacts/:contactId/notes.
 *
 *   GET    /contacts/:contactId/notes           paged list (from/to offsets)
 *   POST   /contacts/:contactId/notes           create
 *   PUT    /contacts/:contactId/notes/:noteId   full replace (body only)
 *   DELETE /contacts/:contactId/notes/:noteId   soft delete
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

const ContactIdParams = z.object({ contactId: z.string().uuid() });
const NoteIdParams    = z.object({ contactId: z.string().uuid(), noteId: z.string().uuid() });
const NoteBody        = z.object({ body: z.string().min(1).max(10000) });
const ListQuery       = z.object({
  from: z.coerce.number().int().nonnegative().default(0),
  to:   z.coerce.number().int().positive().max(200).default(20),
});

export async function notesRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ──────────────────────────────────────────────────────────────────
  f.get('/contacts/:contactId/notes', {
    schema: { params: ContactIdParams, querystring: ListQuery },
  }, async (req) => {
    const { orgId } = req.scope;
    const { contactId } = req.params;
    const { from, to } = req.query;
    const limit = to - from;

    const where = and(
      eq(schema.contactNotes.orgId, orgId),
      eq(schema.contactNotes.contactId, contactId),
      isNull(schema.contactNotes.deletedAt),
    );

    const [rows, countRows] = await Promise.all([
      db.select().from(schema.contactNotes).where(where)
        .orderBy(desc(schema.contactNotes.createdAt))
        .limit(limit).offset(from),
      db.select({ total: sql<number>`count(*)::int` }).from(schema.contactNotes).where(where),
    ]);

    return { items: rows, total: countRows[0]?.total ?? 0, from, to };
  });

  // ─── Create ────────────────────────────────────────────────────────────────
  f.post('/contacts/:contactId/notes', {
    schema: { params: ContactIdParams, body: NoteBody },
  }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { contactId } = req.params;

    const [created] = await db.insert(schema.contactNotes).values({
      orgId, agentId, contactId,
      body: req.body.body,
    }).returning();

    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req, action: 'create', entityType: 'contact_note',
      entityId: created.id, after: created,
    });

    return reply.code(201).send(created);
  });

  // ─── Update ────────────────────────────────────────────────────────────────
  f.put('/contacts/:contactId/notes/:noteId', {
    schema: { params: NoteIdParams, body: NoteBody },
  }, async (req, reply) => {
    const { orgId } = req.scope;
    const { contactId, noteId } = req.params;

    const before = await db.select().from(schema.contactNotes).where(and(
      eq(schema.contactNotes.id, noteId),
      eq(schema.contactNotes.orgId, orgId),
      eq(schema.contactNotes.contactId, contactId),
      isNull(schema.contactNotes.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Note not found');

    const [updated] = await db.update(schema.contactNotes)
      .set({ body: req.body.body, updatedAt: new Date() })
      .where(and(
        eq(schema.contactNotes.id, noteId),
        eq(schema.contactNotes.orgId, orgId),
      ))
      .returning();

    await recordAudit({
      request: req, action: 'update', entityType: 'contact_note',
      entityId: noteId, before: before[0], after: updated,
    });

    return updated;
  });

  // ─── Delete ────────────────────────────────────────────────────────────────
  f.delete('/contacts/:contactId/notes/:noteId', {
    schema: { params: NoteIdParams },
  }, async (req, reply) => {
    const { orgId } = req.scope;
    const { contactId, noteId } = req.params;

    const before = await db.select().from(schema.contactNotes).where(and(
      eq(schema.contactNotes.id, noteId),
      eq(schema.contactNotes.orgId, orgId),
      eq(schema.contactNotes.contactId, contactId),
      isNull(schema.contactNotes.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Note not found');

    await db.update(schema.contactNotes)
      .set({ deletedAt: new Date() })
      .where(and(
        eq(schema.contactNotes.id, noteId),
        eq(schema.contactNotes.orgId, orgId),
      ));

    await recordAudit({
      request: req, action: 'delete', entityType: 'contact_note',
      entityId: noteId, before: before[0],
    });

    return reply.code(204).send();
  });
}
