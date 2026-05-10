/**
 * /events — Server-Sent Events stream for the CRM agent.
 *
 *   GET /events           Hold-open HTTP connection. Pushes scoped events
 *                         (filtered to the authenticated agent) so the
 *                         CRM frontend can show toasts, unread badges,
 *                         and live-update chat panels without polling.
 *
 * Filter rule:
 *   • For listing_message_created: emit only when ev.agentId matches the
 *     authenticated agent. Skip echoes of the agent's own messages
 *     (their POST already updated their UI).
 *
 * Auth:
 *   Browsers' EventSource doesn't send custom headers, so dev mode reads
 *   X-Dev-* equivalents from query params. Production replaces this with
 *   a JWT cookie auto-attached on the EventSource open.
 *
 * Frame format (text/event-stream):
 *   event: listing_message_created
 *   data: {"id":"...","accountId":"...","listingId":"...","body":"...",
 *          "visitorEmail":"...","visitorName":"...","createdAt":"..."}
 *
 *   event: heartbeat
 *   data: {"ts":"..."}
 */
import type { FastifyInstance } from 'fastify';
import { subscribe, type PortfolioEvent } from '../lib/events-bus.js';

export async function eventsRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/events', async (req, reply) => {
    // Reuse middleware-attached scope when present (header auth path).
    // Otherwise fall back to query params for browser EventSource (dev).
    let agentId: string | null = (req as any).scope?.agentId ?? null;
    if (!agentId) {
      const q = req.query as Record<string, string | undefined>;
      if (q.agentId) agentId = q.agentId;
    }
    if (!agentId) return reply.code(401).send({ error: 'unauthorized' });

    // CORS: hijacking the response bypasses @fastify/cors, so echo the
    // request's Origin header here (browsers reject SSE without these
    // when the connection is cross-origin, which it is in dev).
    const origin = String(req.headers.origin || '*');
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type':                'text/event-stream',
      'Cache-Control':               'no-cache, no-transform',
      'Connection':                  'keep-alive',
      'X-Accel-Buffering':           'no',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Vary':                        'Origin',
    });
    res.write('event: ready\ndata: {}\n\n');

    const send = (event: string, data: unknown) => {
      try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
      catch { /* socket closed */ }
    };

    const dispatch = (ev: PortfolioEvent) => {
      if (ev.type === 'listing_message_created') {
        // Wrong agent → drop.
        if (ev.agentId !== agentId) return;
        // Agent's own message → drop the echo (their UI already updated).
        if (ev.authorAgentId === agentId) return;
        send(ev.type, ev);
        return;
      }
      if (ev.type === 'presence_changed') {
        // Forward only presence for visitors this agent owns.
        if (ev.agentId !== agentId) return;
        send(ev.type, ev);
        return;
      }
      if (ev.type === 'lead_created') {
        // Forward inquiry-form leads to their owning agent. Drives the
        // Dashboard "New Leads" widget's live update without a refresh.
        if (ev.agentId !== agentId) return;
        send(ev.type, ev);
        return;
      }
    };

    const unsubscribe = subscribe(dispatch);
    const hb = setInterval(() => send('heartbeat', { ts: new Date().toISOString() }), 25_000);

    req.raw.on('close', () => {
      clearInterval(hb);
      unsubscribe();
      try { res.end(); } catch { /* ignore */ }
    });
  });
}
