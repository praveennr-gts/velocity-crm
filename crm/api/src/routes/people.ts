/**
 * People routes — sub-contacts inside a household/company contact.
 *
 *   GET    /people                       list all sub-people for the agent's contacts
 *   GET    /people/:id                   single person
 *   POST   /people                       create (must include contactId)
 *   PATCH  /people/:id                   partial update
 *   DELETE /people/:id                   soft delete
 *
 * Tenant scoping is enforced via the parent contact: a person row is only
 * visible if the parent contact is also visible to the requesting agent.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

// Canonical person roles — must match DEFAULT_RELATIONSHIPS in ContactDetail.tsx
// and CF_RELATIONSHIPS in ContactForm.tsx. Add new values here AND in those
// frontend constants together; never accept open strings.
const PERSON_ROLES = [
  'Primary', 'Spouse', 'Partner', 'Co-Signer',
  'Attorney', 'Family Member', 'Friend', 'Other',
] as const;

const PersonBody = z.object({
  contactId:    z.string().uuid(),
  role:         z.enum(PERSON_ROLES).nullish(),
  name:         z.string().max(255).nullish(),
  email:        z.string().email().max(255).nullish(),
  phone1:       z.string().max(40).nullish(),
  phone1Type:   z.string().max(20).nullish(),
  phone2:       z.string().max(40).nullish(),
  phone2Type:   z.string().max(20).nullish(),
  company:      z.string().max(255).nullish(),
  title:        z.string().max(255).nullish(),
  birthday:     z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  address:      z.string().max(255).nullish(),
  city:         z.string().max(100).nullish(),
  state:        z.string().max(100).nullish(),
  zip:          z.string().max(20).nullish(),
  country:      z.string().max(100).nullish(),
  website:      z.string().max(500).nullish(),
  sortOrder:    z.number().int().nonnegative().optional(),
  // Sub-person provider linkage. The DB column has existed since the
  // schema was defined; the Zod schema just didn't accept it, so push
  // operations that set resourceName on a sub-person never persisted
  // it. After refresh the sub-person looked unlinked and the next push
  // tried to create a fresh duplicate in Google.
  resourceName: z.string().max(255).nullish(),
  // Social link (value, type discriminator). Mirrors the contact-level
  // pair added in migration 0005. Sub-people now have their own social
  // link separate from the household / primary's, instead of inheriting.
  social:       z.string().max(500).nullish(),
  socialType:   z.string().max(40).nullish(),
});

const CreateBody = PersonBody.extend({ id: z.string().uuid().optional() });
const UpdateBody = PersonBody.partial();
const IdParams = z.object({ id: z.string().uuid() });

export async function peopleRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List (scoped to agent via parent contacts) ─────────────────────────
  f.get('/people', async (req) => {
    const { orgId, agentId } = req.scope;
    // Inner query: agent's live contacts. Outer: people whose contact_id is in that set.
    const visibleContactIds = db.select({ id: schema.contacts.id }).from(schema.contacts).where(and(
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    ));
    const rows = await db.select().from(schema.people).where(and(
      inArray(schema.people.contactId, visibleContactIds),
      isNull(schema.people.deletedAt),
    )).orderBy(asc(schema.people.contactId), asc(schema.people.sortOrder));
    return { data: rows };
  });

  // ─── Get one ────────────────────────────────────────────────────────────
  f.get('/people/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const rows = await db.select({
      person: schema.people,
    })
      .from(schema.people)
      .innerJoin(schema.contacts, eq(schema.people.contactId, schema.contacts.id))
      .where(and(
        eq(schema.people.id, id),
        eq(schema.contacts.orgId, orgId),
        eq(schema.contacts.agentId, agentId),
        isNull(schema.people.deletedAt),
        isNull(schema.contacts.deletedAt),
      ))
      .limit(1);
    if (rows.length === 0) return reply.notFound('Person not found');
    return rows[0]!.person;
  });

  // ─── Create ─────────────────────────────────────────────────────────────
  f.post('/people', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;

    // Verify parent contact is visible to this agent.
    const parent = await db.select({ id: schema.contacts.id }).from(schema.contacts).where(and(
      eq(schema.contacts.id, body.contactId),
      eq(schema.contacts.orgId, orgId),
      eq(schema.contacts.agentId, agentId),
      isNull(schema.contacts.deletedAt),
    )).limit(1);
    if (parent.length === 0) return reply.notFound('Parent contact not found');

    const [created] = await db.insert(schema.people).values({
      ...(body.id ? { id: body.id } : {}),
      contactId: body.contactId,
      role: body.role ?? null,
      name: body.name ?? null,
      email: body.email ?? null,
      phone1: body.phone1 ?? null,
      phone1Type: body.phone1Type ?? null,
      phone2: body.phone2 ?? null,
      phone2Type: body.phone2Type ?? null,
      company: body.company ?? null,
      title: body.title ?? null,
      birthday: body.birthday ?? null,
      address: body.address ?? null,
      city: body.city ?? null,
      state: body.state ?? null,
      zip: body.zip ?? null,
      country: body.country ?? null,
      website: body.website ?? null,
      sortOrder: body.sortOrder ?? 0,
      // Sub-person provider linkage on create — see PersonBody comment.
      resourceName: body.resourceName ?? null,
      social:       body.social ?? null,
      socialType:   body.socialType ?? null,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({ request: req, action: 'create', entityType: 'person', entityId: created.id, after: created });
    return reply.code(201).send(created);
  });

  // ─── Update ─────────────────────────────────────────────────────────────
  f.patch('/people/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    // Tenant check via parent contact join.
    const guard = await db.select({ pid: schema.people.id }).from(schema.people)
      .innerJoin(schema.contacts, eq(schema.people.contactId, schema.contacts.id))
      .where(and(
        eq(schema.people.id, id),
        eq(schema.contacts.orgId, orgId),
        eq(schema.contacts.agentId, agentId),
        isNull(schema.people.deletedAt),
        isNull(schema.contacts.deletedAt),
      )).limit(1);
    if (guard.length === 0) return reply.notFound('Person not found');

    const before = (await db.select().from(schema.people).where(eq(schema.people.id, id)).limit(1))[0];
    const [updated] = await db.update(schema.people).set({ ...body, updatedAt: new Date() })
      .where(eq(schema.people.id, id)).returning();

    await recordAudit({ request: req, action: 'update', entityType: 'person', entityId: id, before, after: updated });
    return updated;
  });

  // ─── Soft delete ────────────────────────────────────────────────────────
  f.delete('/people/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const guard = await db.select({ pid: schema.people.id }).from(schema.people)
      .innerJoin(schema.contacts, eq(schema.people.contactId, schema.contacts.id))
      .where(and(
        eq(schema.people.id, id),
        eq(schema.contacts.orgId, orgId),
        eq(schema.contacts.agentId, agentId),
        isNull(schema.people.deletedAt),
        isNull(schema.contacts.deletedAt),
      )).limit(1);
    if (guard.length === 0) return reply.notFound('Person not found');

    const before = (await db.select().from(schema.people).where(eq(schema.people.id, id)).limit(1))[0];
    await db.update(schema.people).set({ deletedAt: new Date() }).where(eq(schema.people.id, id));

    await recordAudit({ request: req, action: 'delete', entityType: 'person', entityId: id, before });
    return reply.code(204).send();
  });
}
