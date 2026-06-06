/**
 * /lead-inquiry — public website inquiry-form lead capture.
 *
 *   POST /lead-inquiry   Public. Accepts { apiKey, name, email, phone?,
 *                        listingId?, listingLabel?, message? }.
 *
 * Distinct from /chat-leads:
 *   /chat-leads  → visitor COMMITTING (chat, save). Creates portfolio.users
 *                  + CRM contact with status='New'.
 *   /lead-inquiry → visitor ASKING (form-fill only). Writes ONLY a CRM
 *                  leads row. Agent reviews from the New Leads queue and
 *                  decides whether to convert.
 *
 * This separation prevents form-fill noise from polluting Active Clients.
 * Industry pattern: Follow Up Boss, kvCORE, BoomTown all park form-fills
 * in a Leads queue first.
 *
 * TODO(Phase 6): SendGrid alert to agent on every submission.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { createCrmLeadInquiry } from '../lib/crm-bridge.js';
import { publishEvent } from '../lib/events-bus.js';
import { env } from '../lib/env.js';

const InquiryBody = z.object({
  apiKey:       z.string().uuid(),
  name:         z.string().min(1).max(255),
  email:        z.string().email().max(255),
  phone:        z.string().max(40).optional(),
  listingId:    z.string().min(1).max(255).optional(),
  listingLabel: z.string().max(500).optional(),
  message:      z.string().max(10000).optional(),
});

export async function leadInquiryRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  f.post('/lead-inquiry', { schema: { body: InquiryBody } }, async (req, reply) => {
    const body = req.body;

    // Validate site — reject unknown api_keys so attackers can't spam arbitrary sites.
    const siteRows = await db.select({
      idClient:    schema.sites.idClient,
      displayName: schema.sites.displayName,
    }).from(schema.sites)
      .where(and(eq(schema.sites.apiKey, body.apiKey), eq(schema.sites.active, true)))
      .limit(1);
    if (siteRows.length === 0) return reply.badRequest('Invalid api_key');

    const isPropertyPage = !!body.listingId;
    const source  = isPropertyPage ? 'Property Website' : 'Broker Website';
    const listing = isPropertyPage ? (body.listingLabel || body.listingId || null) : null;

    try {
      const created = await createCrmLeadInquiry({
        name:    body.name.trim(),
        email:   body.email.trim(),
        phone:   body.phone?.trim() || null,
        message: body.message?.trim() || null,
        source,
        listing,
      });

      // Push lead_created event for agent SSE toast. Fire-and-forget.
      void publishEvent({
        type:       'lead_created',
        leadId:     created.id,
        agentId:    env.CRM_DEV_AGENT_ID,
        name:       body.name.trim(),
        email:      body.email.trim(),
        phone:      body.phone?.trim() || null,
        source,
        message:    body.message?.trim() || null,
        listing,
        receivedAt: new Date().toISOString(),
      });

      return reply.code(201).send({ leadId: created.id });
    } catch (err) {
      console.warn('[lead-inquiry] CRM create failed:', err instanceof Error ? err.message : err);
      return reply.internalServerError('Could not create lead — please try again');
    }
  });
}
