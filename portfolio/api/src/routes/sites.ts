/**
 * portfolio.sites routes — broker/agent website registry.
 *
 *   GET /sites/by-api-key?key=... Public: website looks up its own context
 *   GET /sites                    Agent: list all sites
 *   GET /sites/:id                Agent: single site
 *   POST /sites                   Agent: register a new site
 *   PATCH /sites/:id              Agent: update display_name or active flag
 *
 * The api_key is the secret each website sends on every request so the
 * Portfolio API can resolve id_client / id_website without exposing raw IDs.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAgent } from '../lib/auth.js';

const IdParams = z.object({ id: z.coerce.number().int().positive() });

const CreateBody = z.object({
  idClient:      z.number().int().positive(),
  idWebsite:     z.number().int().positive(),
  displayName:   z.string().min(1).max(255),
  agentLegacyId: z.string().max(50).optional(),
  active:        z.boolean().optional(),
});

const UpdateBody = z.object({
  displayName:   z.string().min(1).max(255).optional(),
  agentLegacyId: z.string().max(50).optional(),
  active:        z.boolean().optional(),
});

export async function sitesRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── Public: website resolves its context from api_key ───────────────────
  // The Affinity website knows its api_key (set at deploy time).
  // Calling this once on page load returns id_client / id_website + display_name.
  f.get('/sites/by-api-key', {
    schema: { querystring: z.object({ key: z.string().uuid() }) },
  }, async (req, reply) => {
    const rows = await db.select({
      id:          schema.sites.id,
      idClient:    schema.sites.idClient,
      idWebsite:   schema.sites.idWebsite,
      displayName: schema.sites.displayName,
      active:      schema.sites.active,
    }).from(schema.sites)
      .where(and(eq(schema.sites.apiKey, req.query.key), eq(schema.sites.active, true)))
      .limit(1);
    if (rows.length === 0) return reply.notFound('Site not found');
    return rows[0];
  });

  // ─── Agent: list ─────────────────────────────────────────────────────────
  f.get('/sites', async (req, reply) => {
    requireAgent(req, reply);
    const rows = await db.select().from(schema.sites).orderBy(schema.sites.dateCreated);
    return { data: rows };
  });

  // ─── Agent: single ───────────────────────────────────────────────────────
  f.get('/sites/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAgent(req, reply);
    const rows = await db.select().from(schema.sites)
      .where(eq(schema.sites.id, req.params.id)).limit(1);
    if (rows.length === 0) return reply.notFound('Site not found');
    return rows[0];
  });

  // ─── Agent: create ───────────────────────────────────────────────────────
  f.post('/sites', { schema: { body: CreateBody } }, async (req, reply) => {
    requireAgent(req, reply);
    const [created] = await db.insert(schema.sites).values({
      idClient:      req.body.idClient,
      idWebsite:     req.body.idWebsite,
      displayName:   req.body.displayName,
      agentLegacyId: req.body.agentLegacyId ?? null,
      active:        req.body.active ?? true,
    }).returning();
    if (!created) return reply.internalServerError('Insert returned no row');
    return reply.code(201).send(created);
  });

  // ─── Agent: update ───────────────────────────────────────────────────────
  f.patch('/sites/:id', { schema: { params: IdParams, body: UpdateBody } }, async (req, reply) => {
    requireAgent(req, reply);
    const guard = await db.select({ id: schema.sites.id }).from(schema.sites)
      .where(eq(schema.sites.id, req.params.id)).limit(1);
    if (guard.length === 0) return reply.notFound('Site not found');
    const [updated] = await db.update(schema.sites)
      .set(req.body)
      .where(eq(schema.sites.id, req.params.id))
      .returning();
    return updated;
  });
}
