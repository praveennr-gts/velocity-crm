/**
 * Saved entries — handles both saved listings AND saved searches in one route.
 * (The real Affinity schema uses a single table for both; we mirror that.)
 *
 *   GET    /saved-entries?idUser=...&entryType=Listing|Search   List entries
 *   GET    /saved-entries/:id                                    Single entry
 *   POST   /saved-entries                                        Save a listing or search
 *   PATCH  /saved-entries/:id                                    Update status / alert / title
 *   DELETE /saved-entries/:id                                    Mark to delete
 *
 *   GET    /saved-entries/:id/notes                              Notes on this entry
 *   POST   /saved-entries/:id/notes                              Add a note
 *   PATCH  /saved-entries/:id/notes/:noteId                      Update a note
 *   DELETE /saved-entries/:id/notes/:noteId                      Delete a note
 *
 * Status values (portfolio CRM statuses for saved listings):
 *   Interested | Suggested | Not Interested | Viewing | Go Tour | Toured
 *
 * Replaces: saved-listings.ts + saved-searches.ts
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAnyAuth } from '../lib/auth.js';
import { canActorAccessUser } from '../lib/user-access.js';

const IdParams     = z.object({ id: z.coerce.number().int().positive() });
const NoteIdParams = z.object({ id: z.coerce.number().int().positive(), noteId: z.coerce.number().int().positive() });

const ENTRY_TYPES = ['Listing', 'Search'] as const;
const STATUSES    = ['Interested', 'Suggested', 'Not Interested', 'Viewing', 'Go Tour', 'Toured'] as const;
const CHANNELS    = ['sales', 'vacation-rentals', 'rental'] as const;

const ListQuery = z.object({
  idUser:     z.coerce.number().int().positive(),
  entryType:  z.enum(ENTRY_TYPES).optional(),
  status:     z.enum(STATUSES).optional(),
  channel:    z.enum(CHANNELS).optional(),
});

const CreateBody = z.object({
  idUser:         z.number().int().positive(),
  entryType:      z.enum(ENTRY_TYPES),
  channel:        z.enum(CHANNELS).default('sales'),
  callString:     z.string().min(1).max(255),     // ES listing ID or search URL
  searchLocation: z.string().max(500).optional(), // null for listings
  price:          z.string().max(100).optional(),
  bedroom:        z.number().int().optional(),
  // Search-only: full criteria object — { price, beds, baths, sqft, types }
  // Stored as JSONB and round-tripped verbatim. Values include ranges {min,max},
  // option strings like '4+', and string arrays — not scalar-column-friendly.
  criteria:       z.record(z.any()).optional(),
  bathsFull:      z.number().int().optional(),
  title:          z.string().max(500).optional(),
  isAlert:        z.boolean().optional(),
  alertType:      z.number().int().optional(),
  status:         z.enum(STATUSES).optional(),
});

const UpdateBody = z.object({
  status:      z.enum(STATUSES).optional(),
  isAlert:     z.boolean().optional(),
  alertType:   z.number().int().optional(),
  title:       z.string().max(500).optional(),
  markToDelete:z.boolean().optional(),
});

const NoteBody = z.object({
  fieldValue: z.string().min(1).max(10000),
  fieldName:  z.string().max(100).default('Note'),
});

export async function savedEntriesRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ────────────────────────────────────────────────────────────────
  f.get('/saved-entries', { schema: { querystring: ListQuery } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessUser(req, req.query.idUser))) {
      return reply.notFound('User not found');
    }
    const conditions = [
      eq(schema.savedEntries.idUser, req.query.idUser),
      eq(schema.savedEntries.markToDelete, false),
    ];
    if (req.query.entryType) conditions.push(eq(schema.savedEntries.entryType, req.query.entryType));
    if (req.query.status)    conditions.push(eq(schema.savedEntries.status!, req.query.status));
    if (req.query.channel)   conditions.push(eq(schema.savedEntries.channel, req.query.channel));

    const rows = await db.select().from(schema.savedEntries)
      .where(and(...conditions))
      .orderBy(desc(schema.savedEntries.dateCreated));
    return { data: rows };
  });

  // ─── Get one ─────────────────────────────────────────────────────────────
  f.get('/saved-entries/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.savedEntries)
      .where(eq(schema.savedEntries.id, req.params.id)).limit(1);
    if (rows.length === 0) return reply.notFound('Entry not found');
    if (!(await canActorAccessUser(req, rows[0]!.idUser))) {
      return reply.notFound('Entry not found');
    }
    return rows[0];
  });

  // ─── Create ──────────────────────────────────────────────────────────────
  // For listings: agent creates with status='Suggested', visitor with 'Interested'.
  // Re-saving an existing (idUser, callString) returns the existing row.
  f.post('/saved-entries', { schema: { body: CreateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const body = req.body;
    if (!(await canActorAccessUser(req, body.idUser))) {
      return reply.notFound('User not found');
    }

    // Idempotent for listings: return existing if already saved.
    if (body.entryType === 'Listing') {
      const existing = await db.select().from(schema.savedEntries)
        .where(and(
          eq(schema.savedEntries.idUser,      body.idUser),
          eq(schema.savedEntries.callString,  body.callString),
          eq(schema.savedEntries.markToDelete, false),
        )).limit(1);
      if (existing.length > 0) return existing[0];
    }

    const actor         = req.actor!;
    const isAgent       = actor.type === 'agent';
    const defaultStatus = body.entryType === 'Listing'
      ? (isAgent ? 'Suggested' : 'Interested')
      : undefined;

    // Look up site for id_client / id_website from the user row.
    const userRows = await db.select({ idClient: schema.users.idClient, idWebsite: schema.users.idWebsite })
      .from(schema.users).where(eq(schema.users.idUser, body.idUser)).limit(1);
    if (userRows.length === 0) return reply.notFound('User not found');
    const { idClient, idWebsite } = userRows[0]!;

    const [created] = await db.insert(schema.savedEntries).values({
      idClient,
      idWebsite,
      idUser:         body.idUser,
      entryType:      body.entryType,
      channel:        body.channel,
      callString:     body.callString,
      searchLocation: body.searchLocation ?? null,
      price:          body.price ?? null,
      bedroom:        body.bedroom ?? null,
      bathsFull:      body.bathsFull ?? null,
      title:          body.title ?? null,
      isAlert:        body.isAlert ?? false,
      alertType:      body.alertType ?? 0,
      status:         body.status ?? defaultStatus ?? null,
      suggestedBy:    isAgent && body.entryType === 'Listing' ? actor.agentId : null,
      suggestedAt:    isAgent && body.entryType === 'Listing' ? new Date() : null,
      criteria:       body.entryType === 'Search' ? (body.criteria ?? null) : null,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');
    return reply.code(201).send(created);
  });

  // ─── Update ──────────────────────────────────────────────────────────────
  f.patch('/saved-entries/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select().from(schema.savedEntries)
      .where(eq(schema.savedEntries.id, req.params.id)).limit(1);
    if (rows.length === 0) return reply.notFound('Entry not found');
    if (!(await canActorAccessUser(req, rows[0]!.idUser))) {
      return reply.notFound('Entry not found');
    }
    const patch: Record<string, unknown> = { lastModified: new Date() };
    if (req.body.status      !== undefined) patch.status      = req.body.status;
    if (req.body.isAlert     !== undefined) patch.isAlert     = req.body.isAlert;
    if (req.body.alertType   !== undefined) patch.alertType   = req.body.alertType;
    if (req.body.title       !== undefined) patch.title       = req.body.title;
    if (req.body.markToDelete !== undefined) patch.markToDelete = req.body.markToDelete;
    const [updated] = await db.update(schema.savedEntries)
      .set(patch).where(eq(schema.savedEntries.id, req.params.id)).returning();
    return updated;
  });

  // ─── Soft delete ─────────────────────────────────────────────────────────
  f.delete('/saved-entries/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const rows = await db.select({ id: schema.savedEntries.id, idUser: schema.savedEntries.idUser })
      .from(schema.savedEntries).where(eq(schema.savedEntries.id, req.params.id)).limit(1);
    if (rows.length === 0) return reply.notFound('Entry not found');
    if (!(await canActorAccessUser(req, rows[0]!.idUser))) {
      return reply.notFound('Entry not found');
    }
    await db.update(schema.savedEntries)
      .set({ markToDelete: true, lastModified: new Date() })
      .where(eq(schema.savedEntries.id, req.params.id));
    return reply.code(204).send();
  });

  // ── Notes ──────────────────────────────────────────────────────────────────

  // GET /saved-entries/:id/notes
  f.get('/saved-entries/:id/notes', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const entryRows = await db.select({ idUser: schema.savedEntries.idUser })
      .from(schema.savedEntries).where(eq(schema.savedEntries.id, req.params.id)).limit(1);
    if (entryRows.length === 0) return reply.notFound('Entry not found');
    if (!(await canActorAccessUser(req, entryRows[0]!.idUser))) {
      return reply.notFound('Entry not found');
    }
    const notes = await db.select().from(schema.savedEntryFields)
      .where(eq(schema.savedEntryFields.idSavedEntry, req.params.id))
      .orderBy(desc(schema.savedEntryFields.dateCreated));
    return { data: notes };
  });

  // POST /saved-entries/:id/notes
  f.post('/saved-entries/:id/notes', { schema: { params: IdParams, body: NoteBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const entryRows = await db.select().from(schema.savedEntries)
      .where(eq(schema.savedEntries.id, req.params.id)).limit(1);
    if (entryRows.length === 0) return reply.notFound('Entry not found');
    const entry = entryRows[0]!;
    if (!(await canActorAccessUser(req, entry.idUser))) {
      return reply.notFound('Entry not found');
    }
    const [created] = await db.insert(schema.savedEntryFields).values({
      idClient:      entry.idClient,
      idWebsite:     entry.idWebsite,
      idUser:        entry.idUser,
      idSavedEntry:  req.params.id,
      fieldName:     req.body.fieldName,
      fieldValue:    req.body.fieldValue,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');
    return reply.code(201).send(created);
  });

  // PATCH /saved-entries/:id/notes/:noteId
  f.patch('/saved-entries/:id/notes/:noteId', { schema: { params: NoteIdParams, body: NoteBody.partial() } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const noteRows = await db.select().from(schema.savedEntryFields)
      .where(and(
        eq(schema.savedEntryFields.id, req.params.noteId),
        eq(schema.savedEntryFields.idSavedEntry, req.params.id),
      )).limit(1);
    if (noteRows.length === 0) return reply.notFound('Note not found');
    if (!(await canActorAccessUser(req, noteRows[0]!.idUser))) {
      return reply.notFound('Note not found');
    }
    const patch: Record<string, unknown> = { lastModified: new Date() };
    if (req.body.fieldValue !== undefined) patch.fieldValue = req.body.fieldValue;
    if (req.body.fieldName  !== undefined) patch.fieldName  = req.body.fieldName;
    const [updated] = await db.update(schema.savedEntryFields)
      .set(patch).where(eq(schema.savedEntryFields.id, req.params.noteId)).returning();
    return updated;
  });

  // DELETE /saved-entries/:id/notes/:noteId
  f.delete('/saved-entries/:id/notes/:noteId', { schema: { params: NoteIdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    const noteRows = await db.select({ idUser: schema.savedEntryFields.idUser })
      .from(schema.savedEntryFields)
      .where(and(
        eq(schema.savedEntryFields.id, req.params.noteId),
        eq(schema.savedEntryFields.idSavedEntry, req.params.id),
      )).limit(1);
    if (noteRows.length === 0) return reply.notFound('Note not found');
    if (!(await canActorAccessUser(req, noteRows[0]!.idUser))) {
      return reply.notFound('Note not found');
    }
    await db.delete(schema.savedEntryFields)
      .where(eq(schema.savedEntryFields.id, req.params.noteId));
    return reply.code(204).send();
  });
}
