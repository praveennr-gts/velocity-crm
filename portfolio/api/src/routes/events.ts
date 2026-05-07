/**
 * /events — Server-Sent Events stream for real-time client updates.
 *
 *   GET /events           Hold-open HTTP connection, JSON events scoped
 *                         to the authenticated actor.
 *
 * For visitors (X-Portfolio-Auth-Type: visitor): events are filtered by
 * the visitor's account memberships — they only receive events for
 * accounts they belong to.
 *
 * For agents (X-Portfolio-Auth-Type: agent): events filtered by the
 * agent's id — only events on accounts the agent owns.
 *
 * Frame format (text/event-stream):
 *   event: listing_message_created
 *   data: {"id":"...","accountId":"...","listingId":"...","body":"...","createdAt":"..."}
 *
 *   event: heartbeat
 *   data: {"ts":"..."}
 *
 * Heartbeat every 25s keeps proxies and load balancers from idle-killing
 * the connection. The browser's EventSource auto-reconnects on drop, so
 * we don't need explicit retry logic on the client.
 *
 * Note about EventSource auth:
 *   Browsers' built-in EventSource doesn't support custom headers. For
 *   the dev mode (header-based auth), the client passes auth via query
 *   params. In production this will be a session cookie auto-attached
 *   by the browser — same as every other API call.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { subscribe, type PortfolioEvent } from '../lib/events-bus.js';

// Resolve the set of accountIds an authenticated visitor can see events
// for (every account they're a member of). Cheap once-per-connection.
async function visitorAccountIds(userId: string): Promise<Set<string>> {
  const rows = await db.select({ accountId: schema.portfolioAccountMembers.accountId })
    .from(schema.portfolioAccountMembers)
    .where(eq(schema.portfolioAccountMembers.userId, userId));
  return new Set(rows.map(r => r.accountId));
}

export async function eventsRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/events', async (req, reply) => {
    // EventSource can't send headers — accept query-param fallbacks.
    // Prefer middleware-attached `req.actor` when set; otherwise reconstruct
    // a minimal one from query string (dev-mode only).
    let actor = req.actor;
    if (!actor) {
      const q = req.query as Record<string, string | undefined>;
      const t = q.authType;
      if (t === 'visitor' && q.userId)  actor = { type: 'visitor', userId: q.userId } as any;
      if (t === 'agent'   && q.agentId) actor = { type: 'agent',   agentId: q.agentId } as any;
    }
    if (!actor) return reply.code(401).send({ error: 'unauthorized' });

    // Pre-compute the filter set for this connection.
    const allowedAccounts = actor.type === 'visitor'
      ? await visitorAccountIds(actor.userId)
      : null;
    const allowedAgentId = actor.type === 'agent' ? actor.agentId : null;

    // Hijack the raw response so we control the bytes ourselves; Fastify
    // is now hands-off for this socket.
    // CORS: hijacking the response bypasses @fastify/cors, so echo the
    // request's Origin header here. Browsers reject cross-origin SSE
    // without these — and in dev the website is on :8091 while this API
    // is on :3001, so it IS cross-origin.
    const origin = String(req.headers.origin || '*');
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type':                'text/event-stream',
      'Cache-Control':               'no-cache, no-transform',
      'Connection':                  'keep-alive',
      'X-Accel-Buffering':           'no',  // disable proxy buffering (nginx)
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Vary':                        'Origin',
    });
    // Initial "ready" frame so the client knows the connection is live.
    res.write('event: ready\ndata: {}\n\n');

    const send = (event: string, data: unknown) => {
      try {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      } catch { /* socket closed; cleanup happens via 'close' below */ }
    };

    // Per-connection event filter — drop anything not relevant to this
    // actor before writing it to the wire.
    const dispatch = (ev: PortfolioEvent) => {
      if (ev.type === 'listing_message_created') {
        // Skip echo-back to the author (their own POST already updated
        // their UI optimistically). Other authors → push.
        if (actor!.type === 'visitor' && ev.authorUserId === actor!.userId) return;
        if (actor!.type === 'agent'   && ev.authorAgentId === actor!.agentId) return;
        if (allowedAccounts && !allowedAccounts.has(ev.accountId)) return;
        if (allowedAgentId   && ev.agentId !== allowedAgentId) return;
        send(ev.type, ev);
      }
    };

    const unsubscribe = subscribe(dispatch);

    // Heartbeat so proxies and the browser don't reap an idle connection.
    const hb = setInterval(() => send('heartbeat', { ts: new Date().toISOString() }), 25_000);

    // Clean up when the client disconnects.
    req.raw.on('close', () => {
      clearInterval(hb);
      unsubscribe();
      try { res.end(); } catch { /* ignore */ }
    });
  });
}
