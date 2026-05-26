/**
 * /agents — public-safe agent profile lookups for the visitor side.
 *
 *   GET /agents/:id  →  { id, name, initials, email }
 *
 * The visitor chat drawer renders the real agent's name + avatar above
 * their messages. Browsers can't reach the CRM API directly (CORS +
 * dev-mode CRM auth), so we proxy through the Portfolio API via the
 * crm-bridge.
 *
 * The response is intentionally a small public-safe subset of the CRM
 * /agents/:id payload — no phone, no orgId, no externalId. If the
 * upstream lookup fails the route returns 404 so the visitor side falls
 * back to a default avatar without leaking error details.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { fetchCrmAgent } from '../lib/crm-bridge.js';

const IdParams = z.object({ id: z.string().uuid() });

export async function agentsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  f.get('/agents/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const a = await fetchCrmAgent(req.params.id);
    if (!a) return reply.notFound('Agent not found');
    return {
      id:       a.id,
      name:     a.name,
      initials: a.initials,
      email:    a.email,
    };
  });
}
