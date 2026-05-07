/**
 * Agents routes — beta-testing user management.
 *
 *   GET    /agents             list agents in the current org
 *   GET    /agents/:id         single agent (used by magic-link bootstrap)
 *   POST   /agents             create
 *   DELETE /agents/:id         hard delete (cascades to their contacts/activities)
 *
 * NOTE: scoped by `org_id` ONLY, not by `agent_id`. This is an admin-style
 * surface where any authenticated agent in an org can manage that org's
 * other agents during beta. When the host platform's auth integrates, this
 * route file goes away — user management moves to the platform.
 *
 * Hard delete is intentional for the beta tool: we want CASCADE to scrub
 * a tester's data when they're removed. Audit log captures the act for
 * traceability.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, asc, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { cloneSeedDataToAgent } from '../lib/demo-clone.js';

const CreateBody = z.object({
  name:       z.string().min(1).max(255),
  email:      z.string().email().max(255).optional().nullable(),
  externalId: z.string().max(255).optional().nullable(),
});

const IdParams = z.object({ id: z.string().uuid() });

export async function agentsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List agents in the org ────────────────────────────────────────────
  f.get('/agents', async (req) => {
    const { orgId } = req.scope;
    const rows = await db.select({
      id: schema.agents.id,
      orgId: schema.agents.orgId,
      externalId: schema.agents.externalId,
      email: schema.agents.email,
      name: schema.agents.name,
      createdAt: schema.agents.createdAt,
    })
      .from(schema.agents)
      .where(eq(schema.agents.orgId, orgId))
      .orderBy(asc(schema.agents.name));
    return { data: rows };
  });

  // ─── Get one ───────────────────────────────────────────────────────────
  f.get('/agents/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId } = req.scope;
    const { id } = req.params;
    const rows = await db.select({
      id: schema.agents.id,
      orgId: schema.agents.orgId,
      externalId: schema.agents.externalId,
      email: schema.agents.email,
      name: schema.agents.name,
      createdAt: schema.agents.createdAt,
    })
      .from(schema.agents)
      .where(and(eq(schema.agents.id, id), eq(schema.agents.orgId, orgId)))
      .limit(1);
    if (rows.length === 0) return reply.notFound('Agent not found');
    return rows[0];
  });

  // ─── Create ────────────────────────────────────────────────────────────
  // New testers automatically get the seed agent's data cloned under their
  // agent_id so they open the CRM to a populated dashboard. Cloning runs in
  // the same transaction as the agent insert so a clone failure rolls the
  // agent creation back too.
  f.post('/agents', { schema: { body: CreateBody } }, async (req, reply) => {
    const { orgId } = req.scope;
    const body = req.body;

    const created = await db.transaction(async (tx) => {
      const [row] = await tx.insert(schema.agents).values({
        orgId,
        name: body.name,
        email: body.email ?? null,
        externalId: body.externalId ?? null,
      }).returning();
      if (!row) throw new Error('Insert returned no row');
      // Clone seed data so the new tester opens to a populated CRM. Failures
      // here roll back the agent creation too — better than half-set-up testers.
      await cloneSeedDataToAgent(tx, orgId, row.id);
      return row;
    });

    await recordAudit({
      request: req,
      action: 'create',
      entityType: 'session',
      entityId: created.id,
      after: { name: created.name, email: created.email },
    });
    return reply.code(201).send(created);
  });

  // ─── Delete (hard, with CASCADE) ───────────────────────────────────────
  f.delete('/agents/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { orgId, agentId } = req.scope;
    const { id } = req.params;

    // Don't let a tester delete themselves.
    if (id === agentId) return reply.conflict('Cannot delete the currently active agent');

    const before = await db.select()
      .from(schema.agents)
      .where(and(eq(schema.agents.id, id), eq(schema.agents.orgId, orgId)))
      .limit(1);
    if (before.length === 0) return reply.notFound('Agent not found');

    await db.delete(schema.agents)
      .where(and(eq(schema.agents.id, id), eq(schema.agents.orgId, orgId)));

    await recordAudit({
      request: req,
      action: 'delete',
      entityType: 'session',
      entityId: id,
      before: before[0],
    });
    return reply.code(204).send();
  });
}
