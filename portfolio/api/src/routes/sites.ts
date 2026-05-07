/**
 * portfolio_sites routes.
 *
 *   GET    /sites          List sites (agent-scoped: returns sites the agent owns)
 *   GET    /sites/:id      Single site (agent must own it)
 *   POST   /sites          Register a new broker/agent/property website
 *   PATCH  /sites/:id      Update display_name / active flag
 *
 * Agent-only routes — visitors don't manage sites. Future: admin-level
 * endpoints for cross-agent site management.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAgent } from '../lib/auth.js';

const SITE_TYPES = ['broker', 'agent', 'property'] as const;

const SiteBody = z.object({
  domain:       z.string().min(1).max(255),
  displayName:  z.string().min(1).max(255),
  siteType:     z.enum(SITE_TYPES),
  active:       z.boolean().optional(),
});
const CreateBody = SiteBody;
const UpdateBody = SiteBody.partial();
const IdParams   = z.object({ id: z.string().uuid() });

export async function sitesRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── List (agent-scoped) ────────────────────────────────────────────
  f.get('/sites', async (req, reply) => {
    requireAgent(req, reply);
    const rows = await db.select().from(schema.portfolioSites)
      .where(eq(schema.portfolioSites.agentId, req.actor.agentId))
      .orderBy(schema.portfolioSites.createdAt);
    return { data: rows };
  });

  // ─── Public lookup by domain ────────────────────────────────────────
  // Visitor-website use only: the page needs its own site_id (a uuid) to
  // pass to /users/register and /users/login, but it knows itself only by
  // its public domain. This route is the bridge. Returns a stripped-down
  // {id, domain, displayName, siteType} — no agent or internal columns.
  f.get('/sites/by-domain', {
    schema: { querystring: z.object({ domain: z.string().min(1).max(255) }) },
  }, async (req, reply) => {
    const rows = await db.select({
      id:          schema.portfolioSites.id,
      domain:      schema.portfolioSites.domain,
      displayName: schema.portfolioSites.displayName,
      siteType:    schema.portfolioSites.siteType,
    }).from(schema.portfolioSites).where(eq(schema.portfolioSites.domain, req.query.domain)).limit(1);
    if (rows.length === 0) return reply.notFound('Site not found');
    return rows[0];
  });

  // ─── Get one ────────────────────────────────────────────────────────
  f.get('/sites/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAgent(req, reply);
    const rows = await db.select().from(schema.portfolioSites).where(and(
      eq(schema.portfolioSites.id, req.params.id),
      eq(schema.portfolioSites.agentId, req.actor.agentId),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Site not found');
    return rows[0];
  });

  // ─── Create ─────────────────────────────────────────────────────────
  f.post('/sites', { schema: { body: CreateBody } }, async (req, reply) => {
    requireAgent(req, reply);
    const body = req.body;
    const [created] = await db.insert(schema.portfolioSites).values({
      domain:      body.domain,
      displayName: body.displayName,
      siteType:    body.siteType,
      agentId:     req.actor.agentId,
      active:      body.active ?? true,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');
    return reply.code(201).send(created);
  });

  // ─── Update ─────────────────────────────────────────────────────────
  f.patch('/sites/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    requireAgent(req, reply);
    const guard = await db.select({ id: schema.portfolioSites.id }).from(schema.portfolioSites).where(and(
      eq(schema.portfolioSites.id, req.params.id),
      eq(schema.portfolioSites.agentId, req.actor.agentId),
    )).limit(1);
    if (guard.length === 0) return reply.notFound('Site not found');

    const [updated] = await db.update(schema.portfolioSites)
      .set({ ...req.body, updatedAt: new Date() })
      .where(eq(schema.portfolioSites.id, req.params.id))
      .returning();
    return updated;
  });
}
