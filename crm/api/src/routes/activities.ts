/**
 * Activities routes.
 *
 *   GET    /activities                 list (filters: contactId, type, status, date range)
 *   GET    /activities/:id             single
 *   POST   /activities                 create
 *   PATCH  /activities/:id             partial update
 *   DELETE /activities/:id             soft delete
 *
 * Tenant scoped via request.scope. Soft-delete + audit on every mutation.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

// 'Web' activities are system-generated entries from the Portfolio website
// (registration, save listing, listing comments, status changes). They use
// the existing schema with subtype to disambiguate (e.g. subtype='Registered').
// 'portfolio' is the source for those rows.
const ACTIVITY_TYPES = ['Call','Tour','Meeting','Email','Text','Web'] as const;
const ACTIVITY_STATUSES = ['planned','completed','cancelled'] as const;
const ACTIVITY_SOURCES = ['crm','google','outlook','portfolio'] as const;

const ActivityBody = z.object({
  contactId:       z.string().uuid().nullish(),
  personId:        z.string().uuid().nullish(),
  type:            z.enum(ACTIVITY_TYPES),
  subtype:         z.string().max(40).nullish(),
  status:          z.enum(ACTIVITY_STATUSES).optional(),
  d:               z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dt:              z.string().datetime().nullish(),
  durationMinutes: z.number().int().min(0).max(1440).nullish(),
  subject:         z.string().max(500).nullish(),
  message:         z.string().max(10000).nullish(),
  location:        z.string().max(500).nullish(),
  invitees:        z.array(z.object({
    email: z.string().email(),
    name: z.string().optional(),
    source: z.string().optional(),
  })).optional(),
  source:          z.enum(ACTIVITY_SOURCES).optional(),
  externalId:      z.string().nullish(),
  externalEtag:    z.string().nullish(),
});

// Accept client-provided id on create so optimistic UI keeps the same id
// locally and remotely.
const CreateBody = ActivityBody.extend({ id: z.string().uuid().optional() });
const UpdateBody = ActivityBody.partial();

const ListQuery = z.object({
  contactId: z.string().uuid().optional(),
  type:      z.enum(ACTIVITY_TYPES).optional(),
  status:    z.enum(ACTIVITY_STATUSES).optional(),
  from:      z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to:        z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit:     z.coerce.number().int().positive().max(10000).default(100),
  offset:    z.coerce.number().int().nonnegative().default(0),
});

const IdParams = z.object({ id: z.string().uuid() });

export async function activitiesRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List ──────────────────────────────────────────────────────────────
  f.get('/activities', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { contactId, type, status, from, to, limit, offset } = req.query;

    const conditions = [
      eq(schema.activities.orgId, orgId),
      eq(schema.activities.agentId, agentId),
      isNull(schema.activities.deletedAt),
    ];
    if (contactId) conditions.push(eq(schema.activities.contactId, contactId));
    if (type)      conditions.push(eq(schema.activities.type, type));
    if (status)    conditions.push(eq(schema.activities.status, status));
    if (from)      conditions.push(gte(schema.activities.d, from));
    if (to)        conditions.push(lte(schema.activities.d, to));

    const [rows, countRows] = await Promise.all([
      db.select().from(schema.activities).where(and(...conditions))
        .orderBy(desc(schema.activities.d), desc(schema.activities.dt))
        .limit(limit).offset(offset),
      db.select({ total: sql<number>`count(*)::int` }).from(schema.activities).where(and(...conditions)),
    ]);
    const total = countRows[0]?.total ?? 0;

    return { data: rows, pagination: { total, limit, offset, returned: rows.length } };
  });

  // ─── Get one ───────────────────────────────────────────────────────────
  f.get('/activities/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const rows = await db.select().from(schema.activities).where(and(
      eq(schema.activities.id, id),
      eq(schema.activities.orgId, orgId),
      eq(schema.activities.agentId, agentId),
      isNull(schema.activities.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Activity not found');
    return rows[0];
  });

  // ─── Create ────────────────────────────────────────────────────────────
  f.post('/activities', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;

    const [created] = await db.insert(schema.activities).values({
      ...(body.id ? { id: body.id } : {}),
      orgId,
      agentId,
      contactId:       body.contactId ?? null,
      personId:        body.personId ?? null,
      type:            body.type,
      subtype:         body.subtype ?? null,
      status:          body.status ?? 'planned',
      d:               body.d,
      dt:              body.dt ? new Date(body.dt) : null,
      durationMinutes: body.durationMinutes ?? null,
      subject:         body.subject ?? null,
      message:         body.message ?? null,
      location:        body.location ?? null,
      invitees:        body.invitees ?? null,
      source:          body.source ?? 'crm',
      externalId:      body.externalId ?? null,
      externalEtag:    body.externalEtag ?? null,
    }).returning();

    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req, action: 'create', entityType: 'activity', entityId: created.id, after: created,
    });
    return reply.code(201).send(created);
  });

  // ─── Update ────────────────────────────────────────────────────────────
  f.patch('/activities/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    const before = await db.select().from(schema.activities).where(and(
      eq(schema.activities.id, id),
      eq(schema.activities.orgId, orgId),
      eq(schema.activities.agentId, agentId),
      isNull(schema.activities.deletedAt),
    )).limit(1);
    if (before.length === 0) return reply.notFound('Activity not found');

    const updateValues: Record<string, unknown> = { ...body, updatedAt: new Date() };
    if (body.dt !== undefined) updateValues.dt = body.dt ? new Date(body.dt) : null;

    const [updated] = await db.update(schema.activities)
      .set(updateValues)
      .where(and(
        eq(schema.activities.id, id),
        eq(schema.activities.orgId, orgId),
        eq(schema.activities.agentId, agentId),
      ))
      .returning();

    await recordAudit({
      request: req, action: 'update', entityType: 'activity', entityId: id,
      before: before[0], after: updated,
    });
    return updated;
  });

  // ─── Soft delete ───────────────────────────────────────────────────────
  f.delete('/activities/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const before = await db.select().from(schema.activities).where(and(
      eq(schema.activities.id, id),
      eq(schema.activities.orgId, orgId),
      eq(schema.activities.agentId, agentId),
      isNull(schema.activities.deletedAt),
    )).limit(1);
    if (before.length === 0) return reply.notFound('Activity not found');

    await db.update(schema.activities)
      .set({ deletedAt: new Date() })
      .where(and(
        eq(schema.activities.id, id),
        eq(schema.activities.orgId, orgId),
        eq(schema.activities.agentId, agentId),
      ));

    await recordAudit({
      request: req, action: 'delete', entityType: 'activity', entityId: id, before: before[0],
    });
    return reply.code(204).send();
  });
}
