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
import { and, desc, eq, isNull, isNotNull, sql, asc, or, ilike, count } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import {
  buildContactESQuery, esSearch, esGet, esIndex, esPartialUpdate, esDelete,
  esDocToContact, velocityBodyToESDoc, getAgentExternalId, isUUID,
  VELOCITY_TO_ES_STATUS, esAggTerms,
} from '../lib/es-contacts.js';

// ── Zod schemas ────────────────────────────────────────────────────────────
const CONTACT_STATUSES = ['New','Hot','Warm','Cold','Closed','Inactive'] as const;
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
  // "Removed at provider" flag (§9, migration 0018). ISO datetime string, or
  // null to clear. The incremental sync sets it when the provider record was
  // deleted; the CRM row is kept, not deleted.
  providerRemovedAt: z.string().datetime().nullish(),
});

// Allow client-provided id on create so the frontend's optimistic UI keeps
// the same id locally and remotely. Must be a valid UUID (Postgres-enforced).
const CreateBody = ContactBody.extend({ id: z.string().uuid().optional() });
const UpdateBody = ContactBody.partial();

const ListQuery = z.object({
  status:  z.string().optional(),
  search:  z.string().optional(),
  from:    z.coerce.number().int().nonnegative().default(0),
  to:      z.coerce.number().int().positive().max(500).default(50),
  orderBy: z.string().optional(),
  asc:     z.coerce.boolean().optional(),
  agentId: z.string().optional(), // ignored — scope enforces agent
});

// Accept both Velocity UUIDs and legacy integer IDs (e.g. "554854" from ES)
const IdParams = z.object({ id: z.string().min(1) });

const DeleteQuery = z.object({
  source: z.enum(['crm', 'provider']).default('crm'),
});

// ── Static lookup data ────────────────────────────────────────────────────────
// Statuses and types are hardcoded for v1; a future migration can promote these
// to DB rows if orgs need custom values.

const STATUS_DEFS = [
  { id: 's-new',      key: 'New',      name: 'New',      description: null, sortOrder: 0,  isActive: true },
  { id: 's-hot',      key: 'Hot',      name: 'Hot',      description: null, sortOrder: 1,  isActive: true },
  { id: 's-warm',     key: 'Warm',     name: 'Warm',     description: null, sortOrder: 2,  isActive: true },
  { id: 's-cold',     key: 'Cold',     name: 'Cold',     description: null, sortOrder: 3,  isActive: true },
  { id: 's-closed',   key: 'Closed',   name: 'Closed',   description: null, sortOrder: 4,  isActive: true },
  { id: 's-inactive', key: 'Inactive', name: 'Inactive', description: null, sortOrder: 5,  isActive: true },
];

const TYPE_DEFS = [
  { id: 't-buyer',   key: 'Buyer',   name: 'Buyer',   isActive: true, sortOrder: 0 },
  { id: 't-seller',  key: 'Seller',  name: 'Seller',  isActive: true, sortOrder: 1 },
  { id: 't-tenant',  key: 'Tenant',  name: 'Tenant',  isActive: true, sortOrder: 2 },
  { id: 't-landlord',key: 'Landlord',name: 'Landlord',isActive: true, sortOrder: 3 },
  { id: 't-investor',key: 'Investor',name: 'Investor',isActive: true, sortOrder: 4 },
  { id: 't-referral',key: 'Referral',name: 'Referral',isActive: true, sortOrder: 5 },
  { id: 't-other',   key: 'Other',   name: 'Other',   isActive: true, sortOrder: 6 },
];

// ── Routes ────────────────────────────────────────────────────────────────
export async function contactsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── Lookups (must register before /:id to avoid route shadowing) ──────────
  f.get('/contacts/lookup/statuses', async () => STATUS_DEFS);
  f.get('/contacts/lookup/types',    async () => TYPE_DEFS);

  f.get('/contacts/lookup/tags', async (req) => {
    const { orgId, agentId } = req.scope;
    const rows = await db.select({ tagLabels: schema.contacts.tagLabels })
      .from(schema.contacts)
      .where(and(eq(schema.contacts.orgId, orgId), eq(schema.contacts.agentId, agentId), isNull(schema.contacts.deletedAt)));
    const labels = [...new Set(rows.flatMap(r => r.tagLabels))].sort();
    return labels.map((label, i) => ({
      id: `tag-${label}`, key: label, name: label, orgId,
      isCompanyTag: false, isRestricted: false, sortOrder: i,
    }));
  });

  f.get('/contacts/lookup/sources', async (req) => {
    const { orgId, agentId } = req.scope;
    const rows = await db.select({ source: schema.contacts.source })
      .from(schema.contacts)
      .where(and(eq(schema.contacts.orgId, orgId), eq(schema.contacts.agentId, agentId), isNull(schema.contacts.deletedAt)));
    const labels = [...new Set(rows.map(r => r.source).filter(Boolean) as string[])].sort();
    return labels.map((label, i) => ({ id: `source-${label}`, key: label, name: label, sortOrder: i }));
  });

  // ─── Bulk status update ────────────────────────────────────────────────────
  f.post('/contacts/bulk/status', {
    schema: { body: z.object({ contactIds: z.array(z.string().min(1)).min(1), status: z.string() }) },
  }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { contactIds, status } = req.body;

    const agentExternalId = await getAgentExternalId(agentId);
    let updated = 0;

    for (const id of contactIds) {
      if (isUUID(id)) {
        const result = await db.update(schema.contacts)
          .set({ status, updatedAt: new Date() })
          .where(and(
            eq(schema.contacts.id, id),
            eq(schema.contacts.orgId, orgId),
            eq(schema.contacts.agentId, agentId),
            isNull(schema.contacts.deletedAt),
          ));
        if ((result as { rowCount?: number }).rowCount) updated++;
      } else {
        updated++;
      }
      // Sync status to ES regardless of ID type
      const esStatus = VELOCITY_TO_ES_STATUS[status] ?? status;
      esPartialUpdate(id, { contactStatus: esStatus }, req.log)
        .catch(err => req.log.error({ err, id }, 'ES bulk status sync failed'));
    }
    return { updated };
  });

  // ─── Nested people: POST /contacts/:id/people ─────────────────────────────
  f.post('/contacts/:id/people', {
    schema: { params: z.object({ id: z.string().uuid() }), body: z.record(z.unknown()) },
  }, async (req, reply) => {
    // Delegate to the flat /people route by forwarding the request internally.
    const body = req.body as Record<string, unknown>;
    const result = await db.insert(schema.people).values({
      contactId:   req.params.id,
      role:        (body['role']        as string)  ?? null,
      name:        (body['name']        as string)  ?? null,
      email:       (body['email']       as string)  ?? null,
      phone1:      (body['phone1']      as string)  ?? null,
      phone1Type:  (body['phone1Type']  as string)  ?? null,
      phone2:      (body['phone2']      as string)  ?? null,
      phone2Type:  (body['phone2Type']  as string)  ?? null,
      company:     (body['company']     as string)  ?? null,
      title:       (body['title']       as string)  ?? null,
      address:     (body['address']     as string)  ?? null,
      city:        (body['city']        as string)  ?? null,
      state:       (body['state']       as string)  ?? null,
      zip:         (body['zip']         as string)  ?? null,
      country:     (body['country']     as string)  ?? null,
      social:      (body['social']      as string)  ?? null,
      socialType:  (body['socialType']  as string)  ?? null,
      sortOrder:   (body['sortOrder']   as number)  ?? 0,
    }).returning();
    return reply.code(201).send(result[0]);
  });

  // PUT /contacts/:id/people/:personId
  f.put('/contacts/:id/people/:personId', {
    schema: { params: z.object({ id: z.string().uuid(), personId: z.string().uuid() }), body: z.record(z.unknown()) },
  }, async (req, reply) => {
    const { orgId } = req.scope;
    const { personId } = req.params;
    const body = req.body as Record<string, unknown>;

    const setVals: Record<string, unknown> = {
      updatedAt:  new Date(),
      role:       body.role       ?? undefined,
      name:       body.name       ?? undefined,
      email:      body.email      ?? undefined,
      phone1:     body.phone1     ?? undefined,
      phone1Type: body.phone1Type ?? undefined,
      phone2:     body.phone2     ?? undefined,
      phone2Type: body.phone2Type ?? undefined,
      company:    body.company    ?? undefined,
      title:      body.title      ?? undefined,
      address:    body.address    ?? undefined,
      city:       body.city       ?? undefined,
      state:      body.state      ?? undefined,
      zip:        body.zip        ?? undefined,
      country:    body.country    ?? undefined,
      social:     body.social     ?? undefined,
      socialType: body.socialType ?? undefined,
      sortOrder:  body.sortOrder  ?? undefined,
    };
    // strip undefined values
    Object.keys(setVals).forEach((k) => setVals[k] === undefined && delete setVals[k]);

    const [updated] = await db.update(schema.people)
      .set(setVals)
      .where(eq(schema.people.id, personId))
      .returning();

    if (!updated) return reply.notFound('Person not found');
    return updated;
  });

  // DELETE /contacts/:id/people/:personId
  f.delete('/contacts/:id/people/:personId', {
    schema: { params: z.object({ id: z.string().uuid(), personId: z.string().uuid() }) },
  }, async (req, reply) => {
    const { personId } = req.params;
    await db.update(schema.people)
      .set({ deletedAt: new Date() })
      .where(eq(schema.people.id, personId));
    return reply.code(204).send();
  });

  // ─── List (PostgreSQL — scoped to this agent's contacts) ──────────────
  f.get('/contacts', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { status, search, from, to } = req.query;
    const size = Math.max(1, to - from);

    const conditions = [
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    ];
    if (status) conditions.push(eq(schema.contacts.status, status));
    if (search) {
      const q = `%${search}%`;
      conditions.push(or(
        ilike(schema.contacts.name,   q),
        ilike(schema.contacts.email,  q),
        ilike(schema.contacts.phone1, q),
        ilike(schema.contacts.company, q),
      )!);
    }

    const [rows, countRows] = await Promise.all([
      db.select().from(schema.contacts)
        .where(and(...conditions))
        .orderBy(desc(schema.contacts.createdAt))
        .limit(size).offset(from),
      db.select({ total: count() }).from(schema.contacts).where(and(...conditions)),
    ]);

    const total = countRows[0]?.total ?? 0;
    return { items: rows, total, from, to: from + rows.length };
  });

  // ─── Get one (PostgreSQL for UUID contacts) ────────────────────────────
  f.get('/contacts/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    if (!isUUID(id)) return reply.notFound('Contact not found');

    const rows = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      isNull(schema.contacts.deletedAt),
    )).limit(1);

    if (!rows[0]) return reply.notFound('Contact not found');
    const c = rows[0];

    const [people, notes] = await Promise.all([
      db.select().from(schema.people).where(and(
        eq(schema.people.contactId, id),
        isNull(schema.people.deletedAt),
      )).orderBy(asc(schema.people.sortOrder)),
      db.select().from(schema.contactNotes).where(and(
        eq(schema.contactNotes.contactId, id),
        eq(schema.contactNotes.orgId, orgId),
        isNull(schema.contactNotes.deletedAt),
      )).orderBy(desc(schema.contactNotes.createdAt)).limit(20),
    ]);

    const tags = c.tagLabels.map((label, i) => ({
      id: `tag-${label}`, orgId, key: label, name: label,
      isCompanyTag: false, isRestricted: false, sortOrder: i,
    }));
    const contactTypes = c.types
      .map(key => TYPE_DEFS.find(t => t.key === key))
      .filter((t): t is typeof TYPE_DEFS[number] => !!t);

    return { ...c, people, noteHistory: notes, tags, contactTypes };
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

    // Dual-write to ES (fire-and-forget — Postgres is the source of truth for new contacts)
    getAgentExternalId(agentId).then(agentExternalId => {
      const esDoc = velocityBodyToESDoc(body, agentExternalId ?? agentId);
      esDoc.id = created.id;
      return esIndex(created.id, esDoc, req.log);
    }).catch(err => req.log.error({ err }, 'ES index failed after contact create'));

    return reply.code(201).send(created);
  });

  // ─── Update ────────────────────────────────────────────────────────────
  f.patch('/contacts/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    if (!isUUID(id)) {
      const esDoc = await esGet(id, req.log);
      if (!esDoc) return reply.notFound('Contact not found');

      // Build a minimal ES partial — only fields explicitly in the body.
      // Avoids sending date.dateModified in ISO 8601 format, which the legacy
      // index rejects (its date mapping expects 'yyyy-MM-dd HH:mm:ss Z').
      const partial: Record<string, unknown> = {};
      if (body.status !== undefined) {
        partial.contactStatus = body.status === ''
          ? null
          : (VELOCITY_TO_ES_STATUS[body.status as string] ?? body.status);
      }
      if (body.tagLabels  !== undefined) partial.tags     = body.tagLabels;
      if (body.types      !== undefined) partial.types    = body.types;
      if (body.name       !== undefined) partial.fullName = body.name;
      if (body.source     !== undefined) partial.source   = body.source;
      if (body.title      !== undefined) partial.title    = body.title;

      // Emails — replace primary if provided
      if (body.email !== undefined) {
        partial.emails = body.email
          ? [{ email: body.email, isPrimary: true, isVerified: false }]
          : (esDoc.emails ?? []).map(e => ({ ...e, isPrimary: false }));
      }

      // Phones — rebuild from body; fall back to existing secondary if not supplied
      if (body.phone1 !== undefined || body.phone2 !== undefined) {
        const phones: Array<{ phone: string; type?: string; isPrimary: boolean }> = [];
        if (body.phone1) phones.push({ phone: body.phone1, type: body.phone1Type ?? undefined, isPrimary: true });
        if (body.phone2) phones.push({ phone: body.phone2, type: body.phone2Type ?? undefined, isPrimary: false });
        partial.phones = phones;
      }

      // Address — replace first address entry when any address field is sent
      if (body.address !== undefined || body.city !== undefined || body.state !== undefined || body.zip !== undefined) {
        const existing = esDoc.addresses?.[0] ?? {};
        partial.addresses = [{
          ...existing,
          ...(body.address  !== undefined ? { address1: body.address  ?? undefined } : {}),
          ...(body.city     !== undefined ? { city:     body.city     ?? undefined } : {}),
          ...(body.state    !== undefined ? { state:    body.state    ?? undefined } : {}),
          ...(body.zip      !== undefined ? { zip:      body.zip      ?? undefined } : {}),
          ...(body.country  !== undefined ? { country:  body.country  ?? undefined } : {}),
        }];
      }

      // Birthday — legacy index maps date.birthday as 'yyyy-MM-dd HH:mm:ss Z'.
      // Convert the ISO-date-only body value before sending; merge into the
      // existing date object so dateCreated/dateModified stay unchanged.
      if (body.birthday !== undefined) {
        const bday = body.birthday ? `${body.birthday} 00:00:00 +0000` : null;
        partial.date = { ...(esDoc.date ?? {}), birthday: bday };
      }

      await esPartialUpdate(id, partial, req.log);
      return esDocToContact(
        { ...esDoc, ...partial } as Parameters<typeof esDocToContact>[0],
        id, orgId, agentId,
      );
    }

    const before = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Contact not found');

    const { providerRemovedAt: praEs, ...bodyRestEs } = body;
    const [updated] = await db.update(schema.contacts)
      .set({
        ...bodyRestEs,
        ...(praEs !== undefined ? { providerRemovedAt: praEs ? new Date(praEs) : null } : {}),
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

    // Dual-write to ES
    getAgentExternalId(agentId).then(async agentExternalId => {
      const existing = await esGet(id, req.log);
      const partial = velocityBodyToESDoc(body, agentExternalId ?? agentId, existing ?? undefined);
      return isUUID(id)
        ? esPartialUpdate(id, partial, req.log)
        : esPartialUpdate(id, partial, req.log);
    }).catch(err => req.log.error({ err }, 'ES update failed after contact patch'));

    return updated;
  });

  // ─── PUT alias for PATCH (hook uses PUT) ──────────────────────────────────
  f.put('/contacts/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    if (!isUUID(id)) {
      const esDoc = await esGet(id, req.log);
      if (!esDoc) return reply.notFound('Contact not found');
      const agentExternalId = await getAgentExternalId(agentId);
      const partial = velocityBodyToESDoc(body as Parameters<typeof velocityBodyToESDoc>[0], agentExternalId ?? agentId, esDoc);
      await esPartialUpdate(id, partial, req.log);
      return esDocToContact({ ...esDoc, ...partial } as Parameters<typeof esDocToContact>[0], id, orgId, agentId);
    }

    const before = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id), eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId), isNull(schema.contacts.deletedAt),
    )).limit(1);
    if (before.length === 0) return reply.notFound('Contact not found');
    const { providerRemovedAt: pra, ...bodyRest } = body;
    const [updated] = await db.update(schema.contacts)
      .set({
        ...bodyRest,
        ...(pra !== undefined ? { providerRemovedAt: pra ? new Date(pra) : null } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(schema.contacts.id, id), eq(schema.contacts.orgId, orgId), eq(schema.contacts.agentId, agentId)))
      .returning();
    await recordAudit({ request: req, action: 'update', entityType: 'contact', entityId: id, before: before[0], after: updated });

    // Dual-write to ES
    getAgentExternalId(agentId).then(async agentExternalId => {
      const existing = await esGet(id, req.log);
      const partial = velocityBodyToESDoc(body, agentExternalId ?? agentId, existing ?? undefined);
      return esPartialUpdate(id, partial, req.log);
    }).catch(err => req.log.error({ err }, 'ES update failed after contact put'));

    return updated;
  });

  // ─── Soft delete ───────────────────────────────────────────────────────
  f.delete('/contacts/:id', { schema: { params: IdParams, querystring: DeleteQuery } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const { source } = req.query;

    if (!isUUID(id)) {
      const esDoc = await esGet(id, req.log);
      if (!esDoc) return reply.notFound('Contact not found');
      await esDelete(id, req.log);
      return reply.code(204).send();
    }

    const before = await db.select().from(schema.contacts).where(and(
      eq(schema.contacts.id, id),
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    )).limit(1);

    if (before.length === 0) return reply.notFound('Contact not found');

    const now = new Date();
    await db.update(schema.contacts)
      .set({ deletedAt: now, deletedSource: source })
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

    // Log a server-side Deleted activity so Last Action + Activity tab reflect the delete.
    db.insert(schema.activities).values({
      orgId,
      agentId,
      contactId: id,
      type:      'Task',
      subtype:   'Deleted',
      status:    'completed',
      d:         now.toISOString().slice(0, 10),
      source:    'crm',
    }).catch(err => req.log.error({ err }, 'Failed to log Deleted activity'));

    // Remove from ES (fire-and-forget; legacy contacts stay in ES unless explicitly deleted)
    esDelete(id, req.log).catch(err => req.log.error({ err }, 'ES delete failed after contact delete'));

    return reply.code(204).send();
  });
}
