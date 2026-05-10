/**
 * /lead-inquiry — public website inquiry-form lead capture.
 *
 *   POST /lead-inquiry    Public route. Accepts {sourceSiteId, name,
 *                         email, phone?, listingId?, message?} from the
 *                         "Request Information" form on a listing
 *                         detail page (or the broker home page).
 *
 * Distinct from /chat-leads:
 *   • /chat-leads is for visitors COMMITTING — chat, save, sign-up.
 *     Creates portfolio_user + portfolio_account + a CRM contact with
 *     status='New' so the agent can immediately correspond.
 *   • /lead-inquiry is for visitors ASKING — form-fill only. Writes
 *     ONLY a CRM `leads` row with source='Property Website' (or
 *     'Broker Website'). The agent reviews from the "New Leads"
 *     dashboard widget and decides whether to convert to a contact.
 *
 * Why this separation matters:
 *   Forcing every form-fill into a contact pollutes the agent's
 *   Active Clients with un-vetted strangers. Forms are noisy — bots,
 *   tire-kickers, accidental submits. Industry pattern (Follow Up
 *   Boss, kvCORE, BoomTown) parks them in a Leads queue first.
 *
 * Email notification:
 *   TODO(SendGrid / Phase 6b): once SendGrid is wired, fire a
 *   transactional email to the site's agent on every successful
 *   submission ("New lead from {visitorName} on {listingAddress}").
 *   Real estate sites universally do this — the email is the
 *   instant-alert channel; the dashboard row is the persistent record.
 *   For now the agent's only signal is the New Leads widget refresh.
 *
 * Listing label:
 *   The Portfolio API doesn't know listing addresses (those live on
 *   the MLS side). The website resolves the address client-side and
 *   passes it as `listingLabel` so the lead row's `listing` field
 *   stores something human-readable for the agent. If absent we fall
 *   back to the raw listingId.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { createCrmLeadInquiry } from '../lib/crm-bridge.js';
import { publishEvent } from '../lib/events-bus.js';
import { env } from '../lib/env.js';

const InquiryBody = z.object({
  sourceSiteId: z.string().uuid(),
  name:         z.string().min(1).max(255),
  email:        z.string().email().max(255),
  phone:        z.string().max(40).optional(),
  // Optional listing context. If present we set source='Property Website'
  // and stash the address in `listing`; otherwise source='Broker Website'.
  listingId:    z.string().min(1).max(255).optional(),
  listingLabel: z.string().max(500).optional(),
  message:      z.string().max(10000).optional(),
});

export async function leadInquiryRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  f.post('/lead-inquiry', { schema: { body: InquiryBody } }, async (req, reply) => {
    const body = req.body;

    // Verify the source site exists. We don't *use* the agent_id today
    // (the bridge uses dev-mode env headers for the single dev agent),
    // but we still validate the site so attackers can't spam arbitrary
    // siteIds. Once real auth ships, the bridge will route the lead to
    // THIS site's owning agent rather than the env-configured fixture.
    const siteRows = await db.select({ id: schema.portfolioSites.id })
      .from(schema.portfolioSites)
      .where(eq(schema.portfolioSites.id, body.sourceSiteId))
      .limit(1);
    if (siteRows.length === 0) {
      return reply.badRequest('source_site_id not found');
    }

    // Compose the lead-row fields. Source convention matches the CRM
    // seed data so existing filters/reports keep working.
    const isPropertyPage = !!body.listingId;
    const source  = isPropertyPage ? 'Property Website' : 'Broker Website';
    const listing = isPropertyPage
      ? (body.listingLabel || body.listingId || null)
      : null;

    try {
      const created = await createCrmLeadInquiry({
        name:    body.name.trim(),
        email:   body.email.trim(),
        phone:   body.phone?.trim() || null,
        message: body.message?.trim() || null,
        source,
        listing,
      });

      // Push a `lead_created` event onto the portfolio_events bus so the
      // CRM API forwards it to the right agent's SSE. Fire-and-forget —
      // the lead row is already persisted; failing the event push must
      // not 500 the inquiry submission. Worst case the agent sees the
      // lead on next dashboard refresh (current behavior pre-event).
      void publishEvent({
        type:       'lead_created',
        leadId:     created.id,
        // Until real auth lands, leads are owned by the dev fixture
        // agent. With multi-agent support this comes from the site row.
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
      console.warn('[lead-inquiry] CRM create failed:',
        err instanceof Error ? err.message : err);
      return reply.internalServerError('Could not create lead');
    }
  });
}
