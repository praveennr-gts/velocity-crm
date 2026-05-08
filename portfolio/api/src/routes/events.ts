/**
 * /events  — Server-Sent Events stream for real-time client updates.
 * /presence — Visitor heartbeat that updates currentListingId.
 *
 *   GET  /events           Hold-open HTTP connection, JSON events scoped
 *                          to the authenticated actor. Visitors are also
 *                          marked online for the duration of this
 *                          connection (presence: SSE-as-presence).
 *   POST /presence         {currentListingId: string|null} — called by
 *                          the visitor on each listing-detail page nav.
 *                          Updates the in-memory presence map and emits
 *                          a presence_changed event so agents see the
 *                          "Viewing X" sub-line update live.
 *
 * Filter rules:
 *   listing_message_created — visitors get events for accounts they
 *     belong to (minus their own echoes); agents get events for their
 *     agentId (minus their own echoes).
 *   presence_changed        — visitors see only their own state (mostly
 *     a no-op on the visitor UI today); agents see all visitors whose
 *     agentId matches theirs.
 *
 * Frame format (text/event-stream):
 *   event: listing_message_created
 *   data: {...}
 *
 *   event: presence_changed
 *   data: {...}
 *
 *   event: heartbeat
 *   data: {"ts":"..."}
 *
 * Heartbeat every 25s keeps proxies + browsers from idle-killing the
 * connection AND refreshes the visitor's lastSeen so the cleanup ticker
 * doesn't mark a still-connected visitor offline.
 *
 * Auth note:
 *   Browsers' EventSource doesn't support custom headers. Dev mode reads
 *   X-Portfolio-* equivalents from query params. Production replaces this
 *   with a session cookie that's auto-attached by the browser.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { subscribe, type PortfolioEvent } from '../lib/events-bus.js';
import { markOnline, markOffline, setListing, touch, onlineForAgent } from '../lib/presence.js';
import { requireVisitor } from '../lib/auth.js';

// Resolve the set of accountIds an authenticated visitor can see events
// for (every account they're a member of). Cheap once-per-connection.
async function visitorAccountIds(userId: string): Promise<Set<string>> {
  const rows = await db.select({ accountId: schema.portfolioAccountMembers.accountId })
    .from(schema.portfolioAccountMembers)
    .where(eq(schema.portfolioAccountMembers.userId, userId));
  return new Set(rows.map(r => r.accountId));
}

// Resolve a visitor's primary account (for presence: which agent owns
// them) plus their email/name for the presence event payload. We want
// this in one query so SSE-open is fast.
async function resolveVisitorPresenceContext(userId: string): Promise<{
  accountId: string; agentId: string; email: string; name: string | null;
} | null> {
  const rows = await db.select({
    accountId: schema.portfolioAccounts.id,
    agentId:   schema.portfolioAccounts.agentId,
    email:     schema.portfolioUsers.email,
    name:      schema.portfolioUsers.name,
  })
    .from(schema.portfolioAccounts)
    .innerJoin(schema.portfolioUsers, eq(schema.portfolioUsers.id, schema.portfolioAccounts.primaryUserId))
    .where(eq(schema.portfolioAccounts.primaryUserId, userId))
    .limit(1);
  if (rows.length === 0) return null;
  return rows[0]!;
}

export async function eventsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── GET /presence/snapshot — currently online visitors ────────────
  // Fetched by the CRM frontend on boot to seed the agent's view of
  // who's online RIGHT NOW (before any new presence_changed events
  // arrive over SSE). Without this, a CRM page refresh clears every
  // green dot until each visitor next changes pages.
  // Returns entries scoped to the calling agent's agentId.
  f.get('/presence/snapshot', {
    schema: { querystring: z.object({ agentId: z.string().uuid().optional() }) },
  }, async (req, reply) => {
    const origin = String(req.headers.origin || '*');
    reply
      .header('Access-Control-Allow-Origin', origin)
      .header('Access-Control-Allow-Credentials', 'true')
      .header('Vary', 'Origin');
    const agentId = req.query.agentId
      || (req.actor?.type === 'agent' ? req.actor.agentId : null);
    return { data: onlineForAgent(agentId) };
  });

  // ─── POST /presence — visitor reports their current listing ─────────
  // Called by portfolio-client.js on each listing-detail-page load.
  // Updates the in-memory presence map and emits presence_changed so
  // agents see the "Viewing X" sub-line update live. Idempotent.
  f.post('/presence', {
    schema: { body: z.object({ currentListingId: z.string().min(1).max(255).nullable() }) },
  }, async (req, reply) => {
    requireVisitor(req, reply);
    await setListing(req.actor.userId, req.body.currentListingId);
    return reply.code(204).send();
  });

  // ─── GET /events — SSE stream + presence-on/off lifecycle ──────────
  fastify.get('/events', async (req, reply) => {
    let actor = req.actor;
    if (!actor) {
      const q = req.query as Record<string, string | undefined>;
      const t = q.authType;
      if (t === 'visitor' && q.userId)  actor = { type: 'visitor', userId: q.userId } as any;
      if (t === 'agent'   && q.agentId) actor = { type: 'agent',   agentId: q.agentId } as any;
    }
    if (!actor) return reply.code(401).send({ error: 'unauthorized' });

    const allowedAccounts = actor.type === 'visitor'
      ? await visitorAccountIds(actor.userId)
      : null;
    const allowedAgentId = actor.type === 'agent' ? actor.agentId : null;

    // For visitors: precompute presence context (account + agent + name)
    // so we can mark them online immediately on connect without a second
    // round-trip per heartbeat.
    let visitorCtx: Awaited<ReturnType<typeof resolveVisitorPresenceContext>> = null;
    if (actor.type === 'visitor') {
      visitorCtx = await resolveVisitorPresenceContext(actor.userId);
    }

    const origin = String(req.headers.origin || '*');
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type':                     'text/event-stream',
      'Cache-Control':                    'no-cache, no-transform',
      'Connection':                       'keep-alive',
      'X-Accel-Buffering':                'no',
      'Access-Control-Allow-Origin':      origin,
      'Access-Control-Allow-Credentials': 'true',
      'Vary':                             'Origin',
    });
    res.write('event: ready\ndata: {}\n\n');

    const send = (event: string, data: unknown) => {
      try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
      catch { /* socket closed; cleanup happens via 'close' below */ }
    };

    // Per-connection event filter.
    const dispatch = (ev: PortfolioEvent) => {
      if (ev.type === 'listing_message_created') {
        if (actor!.type === 'visitor' && ev.authorUserId  === actor!.userId)  return;
        if (actor!.type === 'agent'   && ev.authorAgentId === actor!.agentId) return;
        if (allowedAccounts && !allowedAccounts.has(ev.accountId)) return;
        if (allowedAgentId  && ev.agentId !== allowedAgentId)      return;
        send(ev.type, ev);
        return;
      }
      if (ev.type === 'presence_changed') {
        // Visitors get only their own presence (rarely useful but
        // harmless). Agents get presence for visitors they own.
        if (actor!.type === 'visitor' && ev.userId !== actor!.userId)  return;
        if (actor!.type === 'agent'   && ev.agentId !== actor!.agentId) return;
        send(ev.type, ev);
        return;
      }
    };

    const unsubscribe = subscribe(dispatch);

    // Heartbeat: keep the connection warm + refresh visitor presence
    // lastSeen so the cleanup ticker doesn't mark them offline.
    const hb = setInterval(() => {
      send('heartbeat', { ts: new Date().toISOString() });
      if (actor!.type === 'visitor') touch(actor!.userId);
    }, 25_000);

    // Mark visitor online (after the SSE response is committed).
    if (actor.type === 'visitor' && visitorCtx) {
      // currentListingId is undefined on first connect; the very next
      // POST /presence call from the page will fill it in.
      void markOnline({
        userId:       actor.userId,
        accountId:    visitorCtx.accountId,
        agentId:      visitorCtx.agentId,
        visitorEmail: visitorCtx.email,
        visitorName:  visitorCtx.name,
        currentListingId: null,
      });
    }

    req.raw.on('close', () => {
      clearInterval(hb);
      unsubscribe();
      // Mark visitor offline on disconnect.
      if (actor!.type === 'visitor') {
        void markOffline(actor!.userId);
      }
      try { res.end(); } catch { /* ignore */ }
    });
  });
}
