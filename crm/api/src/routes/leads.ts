/**
 * Leads routes.
 *
 *   GET    /leads/lookup/statuses      static status definitions
 *   GET    /leads/lookup/types         static lead type definitions
 *   GET    /leads/lookup/activity-types  static activity type codes
 *   GET    /leads/lookup/sources       distinct source values
 *   GET    /leads                      list (filters: status/leadStatus, source, search)
 *   GET    /leads/:id                  single (LeadDetail shape)
 *   POST   /leads                      create
 *   PATCH  /leads/:id                  partial update
 *   PUT    /leads/:id                  alias for PATCH
 *   PUT    /leads/:id/assign           reassign to another agent
 *   DELETE /leads/:id                  soft delete
 *   GET    /leads/:id/activities       list activities for this lead
 *   POST   /leads/:id/activities       create activity for this lead
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';

const LEAD_STATUSES = ['new','matched','converted','dismissed'] as const;

const LEAD_TYPE_DEFS = [
  { id: 'lt-buyer',    orgId: null, key: 'Buyer',    name: 'Buyer',    isActive: true, sortOrder: 0 },
  { id: 'lt-seller',  orgId: null, key: 'Seller',   name: 'Seller',   isActive: true, sortOrder: 1 },
  { id: 'lt-tenant',  orgId: null, key: 'Tenant',   name: 'Tenant',   isActive: true, sortOrder: 2 },
  { id: 'lt-investor',orgId: null, key: 'Investor', name: 'Investor', isActive: true, sortOrder: 3 },
  { id: 'lt-referral',orgId: null, key: 'Referral', name: 'Referral', isActive: true, sortOrder: 4 },
];

const LEAD_STATUS_DEFS = [
  { id: 'ls-new',       orgId: null, key: 'new',       name: 'New',       description: null, sortOrder: 0, isActive: true },
  { id: 'ls-matched',   orgId: null, key: 'matched',   name: 'Matched',   description: null, sortOrder: 1, isActive: true },
  { id: 'ls-converted', orgId: null, key: 'converted', name: 'Converted', description: null, sortOrder: 2, isActive: true },
  { id: 'ls-dismissed', orgId: null, key: 'dismissed', name: 'Dismissed', description: null, sortOrder: 3, isActive: true },
];

const ACTIVITY_TYPE_DEFS = [
  { id: 'lat-1', code: 1, name: 'Phone Call',    description: null, isLogType: true,  sortOrder: 0, isActive: true },
  { id: 'lat-2', code: 2, name: 'Email',         description: null, isLogType: true,  sortOrder: 1, isActive: true },
  { id: 'lat-3', code: 3, name: 'Text',          description: null, isLogType: true,  sortOrder: 2, isActive: true },
  { id: 'lat-4', code: 4, name: 'Meeting',       description: null, isLogType: true,  sortOrder: 3, isActive: true },
  { id: 'lat-5', code: 5, name: 'Note',          description: null, isLogType: true,  sortOrder: 4, isActive: true },
  { id: 'lat-6', code: 6, name: 'Tour',          description: null, isLogType: true,  sortOrder: 5, isActive: true },
  { id: 'lat-7', code: 7, name: 'Status Change', description: null, isLogType: false, sortOrder: 6, isActive: true },
  { id: 'lat-8', code: 8, name: 'Assignment',    description: null, isLogType: false, sortOrder: 7, isActive: true },
];

const ACTIVITY_CODE_TO_TYPE: Record<number, string> = {
  1: 'Call', 2: 'Email', 3: 'Text', 4: 'Meeting', 5: 'Meeting', 6: 'Tour',
};
const ACTIVITY_TYPE_TO_CODE: Record<string, number> = {
  Call: 1, Email: 2, Text: 3, Meeting: 4, Tour: 6, Web: 7, Chat: 7,
};

function toLead(row: typeof schema.leads.$inferSelect) {
  return {
    ...row,
    leadStatusKey:   row.status,
    leadTypeKey:     null,
    assignedAgentId: row.agentId,
    dateAssigned:    null,
    dateLastActive:  null,
    leadFlag:        null,
    referralAmount:  null,
    websiteId:       null,
  };
}

const LeadBody = z.object({
  contactId: z.string().uuid().nullish(),
  name:      z.string().max(255).nullish(),
  email:     z.string().email().max(255).nullish(),
  phone:     z.string().max(40).nullish(),
  source:    z.string().max(100).nullish(),
  message:   z.string().max(10000).nullish(),
  listing:   z.string().max(500).nullish(),
  status:    z.enum(LEAD_STATUSES).optional(),
}).refine((v) => !!(v.name || v.email || v.phone), {
  message: 'At least one of name, email, or phone must be provided',
});

const CreateBody = LeadBody;
const UpdateBody = z.object({
  contactId: z.string().uuid().nullish(),
  name:      z.string().max(255).nullish(),
  email:     z.string().email().max(255).nullish(),
  phone:     z.string().max(40).nullish(),
  source:    z.string().max(100).nullish(),
  message:   z.string().max(10000).nullish(),
  listing:   z.string().max(500).nullish(),
  status:    z.enum(LEAD_STATUSES).optional(),
}).partial();

const ListQuery = z.object({
  status:         z.enum(LEAD_STATUSES).optional(),
  leadStatus:     z.enum(LEAD_STATUSES).optional(), // frontend alias for status
  source:         z.string().optional(),
  leadType:       z.string().optional(),            // ignored — no leadType column yet
  workflowStatus: z.string().optional(),            // ignored — maps to status
  search:         z.string().optional(),
  from:           z.coerce.number().int().nonnegative().default(0),
  to:             z.coerce.number().int().positive().max(500).default(50),
  orderBy:        z.string().optional(),
  asc:            z.coerce.boolean().optional(),
  agentId:        z.string().optional(), // ignored — scope enforces agent
});

const IdParams      = z.object({ id: z.string().uuid() });
const ActivityQuery = z.object({
  from: z.coerce.number().int().nonnegative().default(0),
  to:   z.coerce.number().int().positive().default(50),
});
const ActivityBody  = z.object({
  activityTypeCode: z.number().int(),
  comments:         z.string().max(10000).optional(),
  contactId:        z.string().uuid().optional(),
});

export async function leadsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── Lookups (must register before /:id to avoid route shadowing) ──────────
  f.get('/leads/lookup/statuses', {}, async () => LEAD_STATUS_DEFS);
  f.get('/leads/lookup/types', {}, async () => LEAD_TYPE_DEFS);
  f.get('/leads/lookup/activity-types', {}, async () => ACTIVITY_TYPE_DEFS);

  f.get('/leads/lookup/sources', {}, async (req) => {
    const { orgId, agentId } = req.scope;
    const rows = await db
      .selectDistinct({ source: schema.leads.source })
      .from(schema.leads)
      .where(and(
        eq(schema.leads.orgId, orgId),
        eq(schema.leads.agentId, agentId),
        isNull(schema.leads.deletedAt),
      ));
    return rows.map(r => r.source).filter(Boolean).sort();
  });

  // ─── List ──────────────────────────────────────────────────────────────
  f.get('/leads', { schema: { querystring: ListQuery } }, async (req) => {
    const { orgId, agentId } = req.scope;
    const { status, leadStatus, source, search, from, to, orderBy, asc: ascending } = req.query;
    const effectiveStatus = status ?? leadStatus;
    const limit  = Math.max(1, to - from);
    const offset = from;

    const conditions = [
      eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId),
      isNull(schema.leads.deletedAt),
    ];
    if (effectiveStatus) conditions.push(eq(schema.leads.status, effectiveStatus));
    if (source) conditions.push(eq(schema.leads.source, source));
    if (search) {
      conditions.push(or(
        ilike(schema.leads.name,  `%${search}%`),
        ilike(schema.leads.email, `%${search}%`),
        ilike(schema.leads.phone, `%${search}%`),
      )!);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const colMap: Record<string, any> = {
      name:       schema.leads.name,
      receivedAt: schema.leads.receivedAt,
      status:     schema.leads.status,
    };
    const col = colMap[orderBy ?? ''] ?? schema.leads.receivedAt;
    const orderExpr = ascending ? asc(col) : desc(col);

    const [rows, countRows] = await Promise.all([
      db.select().from(schema.leads).where(and(...conditions))
        .orderBy(orderExpr)
        .limit(limit).offset(offset),
      db.select({ total: sql<number>`count(*)::int` }).from(schema.leads).where(and(...conditions)),
    ]);
    const total = countRows[0]?.total ?? 0;
    return { items: rows.map(toLead), total, from, to: from + rows.length };
  });

  // ─── Get one (LeadDetail shape) ────────────────────────────────────────
  f.get('/leads/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const rows = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id),
      eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId),
      isNull(schema.leads.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Lead not found');
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const lead = rows[0]!;
    return {
      ...toLead(lead),
      recentActivities:   [],
      recordAssociations: [],
      inquiry: lead.message
        ? { id: lead.id, leadId: lead.id, source: lead.source, message: lead.message, listing: lead.listing, receivedAt: lead.receivedAt }
        : null,
    };
  });

  // ─── Create ────────────────────────────────────────────────────────────
  f.post('/leads', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const body = req.body;
    const [created] = await db.insert(schema.leads).values({
      orgId, agentId,
      contactId: body.contactId ?? null,
      name:      body.name ?? null,
      email:     body.email ?? null,
      phone:     body.phone ?? null,
      source:    body.source ?? null,
      message:   body.message ?? null,
      listing:   body.listing ?? null,
      status:    body.status ?? 'new',
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');

    await recordAudit({
      request: req, action: 'create', entityType: 'lead', entityId: created.id, after: created,
    });
    return reply.code(201).send(toLead(created));
  });

  // ─── Update (PATCH) ────────────────────────────────────────────────────
  f.patch('/leads/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    const before = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id), eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId), isNull(schema.leads.deletedAt),
    )).limit(1);
    if (before.length === 0) return reply.notFound('Lead not found');

    const [updated] = await db.update(schema.leads)
      .set(body)
      .where(and(eq(schema.leads.id, id), eq(schema.leads.orgId, orgId), eq(schema.leads.agentId, agentId)))
      .returning();

    await recordAudit({
      request: req, action: 'update', entityType: 'lead', entityId: id,
      before: before[0], after: updated,
    });
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    return toLead(updated!);
  });

  // ─── Update (PUT alias) ────────────────────────────────────────────────
  f.put('/leads/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const body = req.body;

    const before = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id), eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId), isNull(schema.leads.deletedAt),
    )).limit(1);
    if (before.length === 0) return reply.notFound('Lead not found');

    const [updated] = await db.update(schema.leads)
      .set(body)
      .where(and(eq(schema.leads.id, id), eq(schema.leads.orgId, orgId), eq(schema.leads.agentId, agentId)))
      .returning();

    await recordAudit({
      request: req, action: 'update', entityType: 'lead', entityId: id,
      before: before[0], after: updated,
    });
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    return toLead(updated!);
  });

  // ─── Assign to agent ──────────────────────────────────────────────────
  f.put('/leads/:id/assign', {
    schema: { params: IdParams, body: z.object({ agentId: z.string().uuid() }) },
  }, async (req, reply) => {
    const { orgId } = req.scope;
    const { id } = req.params;
    const { agentId: newAgentId } = req.body;

    const [updated] = await db.update(schema.leads)
      .set({ agentId: newAgentId })
      .where(and(eq(schema.leads.id, id), eq(schema.leads.orgId, orgId), isNull(schema.leads.deletedAt)))
      .returning();
    if (!updated) return reply.notFound('Lead not found');
    return toLead(updated);
  });

  // ─── Soft delete ───────────────────────────────────────────────────────
  f.delete('/leads/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    const before = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id), eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId), isNull(schema.leads.deletedAt),
    )).limit(1);
    if (before.length === 0) return reply.notFound('Lead not found');

    await db.update(schema.leads)
      .set({ deletedAt: new Date() })
      .where(and(eq(schema.leads.id, id), eq(schema.leads.orgId, orgId), eq(schema.leads.agentId, agentId)));

    await recordAudit({
      request: req, action: 'delete', entityType: 'lead', entityId: id, before: before[0],
    });
    return reply.code(204).send();
  });

  // ─── Activities ─────────────────────────────────────────────────────────
  f.get('/leads/:id/activities', {
    schema: { params: IdParams, querystring: ActivityQuery },
  }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const { from, to } = req.query;
    const limit = Math.max(1, to - from);

    const lead = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id), eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId), isNull(schema.leads.deletedAt),
    )).limit(1);
    if (!lead[0]) return reply.notFound('Lead not found');

    if (!lead[0].contactId) return { items: [], total: 0, from, to };

    const cond = [
      eq(schema.activities.orgId, orgId),
      eq(schema.activities.contactId, lead[0].contactId),
      isNull(schema.activities.deletedAt),
    ];
    const [rows, countRows] = await Promise.all([
      db.select().from(schema.activities).where(and(...cond))
        .orderBy(desc(schema.activities.createdAt))
        .limit(limit).offset(from),
      db.select({ total: sql<number>`count(*)::int` }).from(schema.activities).where(and(...cond)),
    ]);
    const total = countRows[0]?.total ?? 0;
    const items = rows.map(a => ({
      id:                 a.id,
      orgId:              a.orgId,
      leadId:             id,
      contactId:          a.contactId,
      activityTypeCode:   ACTIVITY_TYPE_TO_CODE[a.type] ?? 1,
      agentId:            a.agentId,
      recordId:           null,
      campaignEmailId:    null,
      comments:           a.message ?? a.subject ?? null,
      replyToActivityId:  null,
      createdAt:          a.createdAt,
    }));
    return { items, total, from, to: from + rows.length };
  });

  f.post('/leads/:id/activities', {
    schema: { params: IdParams, body: ActivityBody },
  }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;
    const { activityTypeCode, comments, contactId: bodyContactId } = req.body;

    const lead = await db.select().from(schema.leads).where(and(
      eq(schema.leads.id, id), eq(schema.leads.orgId, orgId),
      eq(schema.leads.agentId, agentId), isNull(schema.leads.deletedAt),
    )).limit(1);
    if (!lead[0]) return reply.notFound('Lead not found');

    const effectiveContactId = bodyContactId ?? lead[0].contactId;
    const activityType = ACTIVITY_CODE_TO_TYPE[activityTypeCode] ?? 'Meeting';
    const today = new Date().toISOString().split('T')[0] as string;

    if (!effectiveContactId) {
      return reply.code(201).send({
        id: crypto.randomUUID(), orgId, leadId: id, contactId: null,
        activityTypeCode, agentId, recordId: null, campaignEmailId: null,
        comments: comments ?? null, replyToActivityId: null, createdAt: new Date(),
      });
    }

    const [createdActivity] = await db.insert(schema.activities).values({
      orgId, agentId,
      contactId: effectiveContactId,
      type:      activityType,
      status:    'completed',
      d:         today,
      dt:        new Date(),
      message:   comments ?? null,
      source:    'crm',
    }).returning();

    if (!createdActivity) return reply.internalServerError('Insert returned no row');

    return reply.code(201).send({
      id:                createdActivity.id,
      orgId:             createdActivity.orgId,
      leadId:            id,
      contactId:         createdActivity.contactId,
      activityTypeCode,
      agentId:           createdActivity.agentId,
      recordId:          null,
      campaignEmailId:   null,
      comments:          createdActivity.message,
      replyToActivityId: null,
      createdAt:         createdActivity.createdAt,
    });
  });
}
