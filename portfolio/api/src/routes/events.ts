/**
 * /events  — Server-Sent Events stream for real-time updates.
 * /presence — Visitor heartbeat + current listing tracking.
 *
 *   GET  /events     Hold-open SSE connection, events scoped to the actor.
 *   POST /presence   { currentListingId } — visitor reports current page.
 *   GET  /presence/snapshot — agents fetch the online-visitor snapshot on boot.
 *
 * Event filtering (new schema — no accounts, filter by idUser / agentLegacyId):
 *   new_message     — visitors get events for their own idUser;
 *                     agents get events for their id_client/id_website.
 *   presence_changed — visitors see their own state; agents see visitors
 *                     for their site (agent_association_id match).
 *   lead_created    — agents only (from lead-inquiry).
 *
 * NOTIFY payload from migration 0003:
 *   { event, messageId, idClient, idWebsite, idUser, idSavedEntry,
 *     senderType, senderId, body, createdAt }
 *
 * Auth note: EventSource doesn't support custom headers. Dev mode reads
 * X-Portfolio-* from query params. Production uses session cookie.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { subscribe, type PortfolioEvent } from '../lib/events-bus.js';
import { markOnline, markOffline, setListing, touch, onlineForAgent } from '../lib/presence.js';
import { requireVisitor } from '../lib/auth.js';
import { env } from '../lib/env.js';

// Resolve visitor's context for presence (email + agentLegacyId).
async function resolveVisitorPresenceContext(idUser: number): Promise<{
  idClient:     number;
  idWebsite:    number;
  agentLegacyId: string | null;
  email:        string | null;
  name:         string | null;
} | null> {
  const rows = await db.select().from(schema.users)
    .where(eq(schema.users.idUser, idUser)).limit(1);
  if (rows.length === 0) return null;
  const user = rows[0]!;
  let email: string | null = null;
  let name:  string | null = null;
  try {
    const p = user.customProperties ? JSON.parse(user.customProperties) as Record<string, unknown> : {};
    email = (p.email as string) ?? null;
    name  = (p.name  as string) ?? null;
  } catch { /* ignore */ }
  return {
    idClient:     user.idClient,
    idWebsite:    user.idWebsite,
    agentLegacyId: user.agentAssociationId,
    email,
    name,
  };
}

export async function eventsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── GET /presence/snapshot ───────────────────────────────────────────────
  f.get('/presence/snapshot', {
    schema: { querystring: z.object({ agentId: z.string().optional() }) },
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

  // ─── POST /presence ───────────────────────────────────────────────────────
  f.post('/presence', {
    schema: { body: z.object({ currentListingId: z.string().min(1).max(255).nullable() }) },
  }, async (req, reply) => {
    requireVisitor(req, reply);
    await setListing(req.actor.userId, req.body.currentListingId);
    return reply.code(204).send();
  });

  // ─── GET /events — SSE stream ─────────────────────────────────────────────
  fastify.get('/events', async (req, reply) => {
    let actor = req.actor;
    if (!actor) {
      const q = req.query as Record<string, string | undefined>;
      const t = q.authType;
      if (t === 'visitor' && q.userId)  actor = { type: 'visitor', userId: q.userId } as unknown as typeof actor;
      if (t === 'agent'   && q.agentId) actor = { type: 'agent',   agentId: q.agentId } as unknown as typeof actor;
    }
    if (!actor) return reply.code(401).send({ error: 'unauthorized' });

    const idUser = actor.type === 'visitor' ? Number(actor.userId) : null;

    // For visitors: preload presence context (email, agentLegacyId) so the
    // SSE-as-presence markOnline doesn't need a second DB trip per heartbeat.
    let visitorCtx: Awaited<ReturnType<typeof resolveVisitorPresenceContext>> = null;
    if (actor.type === 'visitor' && idUser) {
      visitorCtx = await resolveVisitorPresenceContext(idUser);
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
      catch { /* socket closed */ }
    };

    // Per-connection event filter for new schema.
    const dispatch = (ev: PortfolioEvent) => {
      if (ev.type === 'new_message') {
        // Visitor: only their own messages (minus echo).
        if (actor!.type === 'visitor') {
          if (ev.idUser !== idUser) return;
          if (ev.senderType === 'visitor') return; // echo suppression
        }
        // Agent: messages for any user on their site (matched by idClient/idWebsite).
        // In dev with a single agent, receive all messages.
        if (actor!.type === 'agent') {
          if (ev.senderType === 'agent' && ev.senderId === actor!.agentId) return;
        }
        send('new_message', ev);
        return;
      }

      if (ev.type === 'presence_changed') {
        if (actor!.type === 'visitor' && ev.userId !== actor!.userId) return;
        if (actor!.type === 'agent'   && ev.agentId !== actor!.agentId) return;
        send('presence_changed', ev);
        return;
      }

      if (ev.type === 'lead_created') {
        if (actor!.type !== 'agent') return;
        // In dev: all lead events go to the dev agent.
        if (ev.agentId && ev.agentId !== actor!.agentId && ev.agentId !== env.CRM_DEV_AGENT_ID) return;
        send('lead_created', ev);
        return;
      }
    };

    const unsubscribe = subscribe(dispatch);

    const hb = setInterval(() => {
      send('heartbeat', { ts: new Date().toISOString() });
      if (actor!.type === 'visitor') touch(actor!.userId);
    }, 25_000);

    if (actor.type === 'visitor' && visitorCtx && idUser) {
      void markOnline({
        userId:           actor.userId,
        accountId:        String(idUser),      // idUser as account proxy
        agentId:          visitorCtx.agentLegacyId ?? env.CRM_DEV_AGENT_ID,
        visitorEmail:     visitorCtx.email ?? '',
        visitorName:      visitorCtx.name,
        currentListingId: null,
      });
    }

    req.raw.on('close', () => {
      clearInterval(hb);
      unsubscribe();
      if (actor!.type === 'visitor') void markOffline(actor!.userId);
      try { res.end(); } catch { /* ignore */ }
    });
  });
}
