/**
 * Contacts routes.
 *
 *   GET    /contacts            list this agent's contacts (paged, sortable, status-filtered, FTS)
 *   GET    /contacts/:id        single contact
 *   POST   /contacts            create
 *   PATCH  /contacts/:id        partial update
 *   DELETE /contacts/:id        soft delete (sets deleted_at)
 *
 * All queries scope by (org_id, agent_id) from request.scope. Every mutation
 * writes an audit_events row capturing before/after snapshots and request
 * metadata.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, isNull, sql, asc } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

// ── Zod schemas ────────────────────────────────────────────────────────────
const CONTACT_STATUSES = ['New','Hot','Warm','Cold','General','Closed','Inactive'] as const;
const DISPLAY_AS = ['person','company'] as const;

const ContactBody = z.object({
  displayAs:    z.enum(DISPLAY_AS).optional(),
  name:         z.string().min(1).max(255),
  email:        z.string().email().max(255).nullish(),
  phone1:       z.string().max(40).nullish(),
  phone1Type:   z.string().max(20).nullish(),
  phone2:       z.string().max(40).nullish(),
  phone2Type:   z.string().max(20).nullish(),
  // Status accepts a known enum value OR an empty string. The CRM uses "" to
  // mean "no status set" (the "None" sentinel in the UI). Without allowing
  // empty here, imports of unstatused contacts fail validation and the row
  // never persists.
  status:       z.union([z.enum(CONTACT_STATUSES), z.literal('')]).optional(),
  source:       z.string().max(100).nullish(),
  score:        z.number().int().min(0).max(100).optional(),
  notes:        z.string().max(5000).nullish(),
  addedDate:    z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  lastContact:  z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  address:      z.string().max(255).nullish(),
  city:         z.string().max(100).nullish(),
  state:        z.string().max(100).nullish(),
  zip:          z.string().max(20).nullish(),
  country:      z.string().max(100).nullish(),
  company:      z.string().max(255).nullish(),
  title:        z.string().max(255).nullish(),
  birthday:     z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  types:        z.array(z.string()).optional(),
  tagLabels:    z.array(z.string()).optional(),
  groupLabels:  z.array(z.string()).optional(),
  // Sync linkage fields. Without these, every PATCH stripped the contact's
  // provider linkage at the API boundary (Zod default drops unknown keys),
  // even though the DB columns existed. That meant after any refresh the
  // contact loaded with syncId=null/resourceName=null, so loadDismissed's
  // CRM-match filter couldn't tie dismissed entries back to their CRM rows
  // and every imported contact appeared as orphaned in Dismissed view.
  syncId:       z.string().max(255).nullish(),
  resourceName: z.string().max(255).nullish(),
  // syncSource is a JSONB snapshot of the last-pulled provider record. Used
  // by runTwoWaySync as the merge baseline for deletion-aware conflict
  // resolution. Anything goes here (provider-shaped object).
  syncSource:   z.any().optional(),
  // Social link (value, type discriminator). See migration 0005 for the
  // full rationale — frontend's social-link UI splits the legacy `website`
  // string into value + type so it can render an icon and build the right
  // URL shape per provider.
  social:       z.string().max(500).nullish(),
  socialType:   z.string().max(40).nullish(),
});

// Allow client-provided id on create so the frontend's optimistic UI keeps
// the same id locally and remotely. Must be a valid UUID (Postgres-enforced).
const CreateBody = ContactBody.extend({ id: z.string().uuid().optional() });
const UpdateBody = ContactBody.partial();

const ListQuery = z.object({
  status:   z.string().optional(),
  search:   z.string().optional(),
  sort:     z.enum(['name', 'last_contact', 'score', 'created_at']).default('last_contact'),
  dir:      z.enum(['asc', 'desc']).default('desc'),
  limit:    z.coerce.number().int().positive().max(200).default(50),
  offset:   z.coerce.number().int().nonnegative().default(0),
});

const IdParams = z.object({ id: z.string().uuid() });

// ── Routes ────────────────────────────────────────────────────────────────
export async function contactsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ──────────────────────────────────────────────────────────────
  f.get('/contacts', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { status, search, sort, dir, limit, offset } = req.query;

    const conditions = [
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    ];
    if (status) conditions.push(eq(schema.contacts.status, status));
    if (search) {
      conditions.push(sql`${schema.contacts}.search_tsv @@ plainto_tsquery('english', ${search})`);
    }

    const sortCol = {
      name:         schema.contacts.name,
      last_contact: schema.contacts.lastContact,
      score:        schema.contacts.score,
      created_at:   schema.contacts.createdAt,
    }[sort];

    const [rows, countRows] = await Promise.all([
      db.select().from(schema.contacts).where(and(...conditions))
        .orderBy(dir === 'asc' ? asc(sortCol) : desc(sortCol))
        .limit(limit).offset(offset),
      db.select({ total: sql<number>`count(*)::int` }).from(schema.contacts).where(and(...conditions)),
    ]);
    const total = countRows[0]?.total ?? 0;

    return { data: rows, pagination: { total, limit, offset, returned: rows.length } };
  });

  // ─── Get one ───────────────────────────────────────────────────────────
  f.get('/contacts/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const rows = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    )).limit(1);

    if (rows.length === 0) return reply.notFound('Contact not found');
    return rows[0];
  });

  // ─── Create ────────────────────────────────────────────────────────────
  f.post('/contacts', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;

    const [created] = await db.insert(schema.contacts).values({
      ...(body.id ? { id: body.id } : {}),
      orgId,
      agentId,
      displayAs:   body.displayAs ?? 'person',
      name:        body.name,
      email:       body.email ?? null,
      phone1:      body.phone1 ?? null,
      phone1Type:  body.phone1Type ?? null,
      phone2:      body.phone2 ?? null,
      phone2Type:  body.phone2Type ?? null,
      // Default to '' (no status) when the client omits it — matches the CRM
      // semantics where unstatused contacts are stored as empty string.
      // Existing seed data with "New" / etc. is unaffected.
      status:      body.status ?? '',
      source:      body.source ?? null,
      score:       body.score ?? 50,
      notes:       body.notes ?? null,
      addedDate:   body.addedDate ?? null,
      lastContact: body.lastContact ?? null,
      address:     body.address ?? null,
      city:        body.city ?? null,
      state:       body.state ?? null,
      zip:         body.zip ?? null,
      country:     body.country ?? null,
      company:     body.company ?? null,
      title:       body.title ?? null,
      birthday:    body.birthday ?? null,
      types:       body.types ?? [],
      tagLabels:   body.tagLabels ?? [],
      groupLabels: body.groupLabels ?? [],
      // Persist provider linkage on create — imports from the Sync flow
      // POST a contact with these set; without including them here, the
      // freshly-created row had NULL linkage and every dismissed entry
      // tied to the import showed up as orphaned in the Dismissed view.
      syncId:       body.syncId ?? null,
      resourceName: body.resourceName ?? null,
      syncSource:   body.syncSource ?? null,
      social:       body.social ?? null,
      socialType:   body.socialType ?? null,
    }).returning();

    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req,
      action: 'create',
      entityType: 'contact',
      entityId: created.id,
      after: created,
    });

    return reply.code(201).send(created);
  });

  // ─── Update ────────────────────────────────────────────────────────────
  f.patch('/contacts/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    const before = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Contact not found');

    const [updated] = await db.update(schema.contacts)
      .set({
        ...body,
        updatedAt: new Date(),
      })
      .where(and(
        eq(schema.contacts.id, id),
        eq(schema.contacts.orgId, orgId),
        eq(schema.contacts.agentId, agentId),
      ))
      .returning();

    await recordAudit({
      request: req,
      action: 'update',
      entityType: 'contact',
      entityId: id,
      before: before[0],
      after: updated,
    });

    return updated;
  });

  // ─── Soft delete ───────────────────────────────────────────────────────
  f.delete('/contacts/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const before = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Contact not found');

    await db.update(schema.contacts)
      .set({ deletedAt: new Date() })
      .where(and(
        eq(schema.contacts.id, id),
        eq(schema.contacts.orgId, orgId),
        eq(schema.contacts.agentId, agentId),
      ));

    await recordAudit({
      request: req,
      action: 'delete',
      entityType: 'contact',
      entityId: id,
      before: before[0],
    });

    return reply.code(204).send();
  });
}
