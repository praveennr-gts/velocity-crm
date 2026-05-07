/**
 * Portfolio API authentication.
 *
 * Two actor types:
 *   • visitor  — registered website user (portfolio_users.id)
 *   • agent    — CRM agent (CRM agents.id, logical FK)
 *
 * Routes attach a guard via the helpers exported below to declare which
 * actor types they accept.
 *
 * ── Dev-mode auth (NODE_ENV != production) ──
 * Routes accept these headers when devAuthEnabled is true:
 *   X-Portfolio-Auth-Type: 'visitor' | 'agent'
 *   X-Portfolio-User-Id:   <uuid>          (when type=visitor)
 *   X-Portfolio-Agent-Id:  <uuid>          (when type=agent)
 *
 * Frontend code (CRM tabs, website simulation pages) sets these headers
 * during local dev so we can build and test without standing up real session
 * infrastructure on the broker websites.
 *
 * ── Production auth (TBD) ──
 * Visitor: validate a session token issued by the broker website. Mechanism
 *          is TBD with the website team — likely a JWT shared secret or a
 *          /verify endpoint they expose.
 * Agent:   validate a JWT issued by the host platform (Gabriels Digital
 *          Marketing Suite). Same JWKS / issuer pattern as the CRM API will
 *          use when its own production auth lands.
 *
 * Until production paths are live, dev-mode headers stay enabled in dev
 * environments only; production rejects all requests if real auth isn't
 * configured. That makes "we're running prod with no auth" impossible.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { devAuthEnabled, env } from './env.js';

export type Actor =
  | { type: 'visitor'; userId: string }
  | { type: 'agent';   agentId: string };

declare module 'fastify' {
  interface FastifyRequest {
    actor?: Actor;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Read dev-mode auth headers. Returns the actor or null if headers are absent
 * / malformed. Throws if NODE_ENV is production (header auth is dev-only).
 */
function readDevAuth(req: FastifyRequest): Actor | null {
  if (!devAuthEnabled) return null;

  const type = String(req.headers['x-portfolio-auth-type'] || '').toLowerCase();
  if (type === 'visitor') {
    const userId = String(req.headers['x-portfolio-user-id'] || '');
    if (!UUID_RE.test(userId)) return null;
    return { type: 'visitor', userId };
  }
  if (type === 'agent') {
    const agentId = String(req.headers['x-portfolio-agent-id'] || '');
    if (!UUID_RE.test(agentId)) return null;
    return { type: 'agent', agentId };
  }
  return null;
}

/**
 * Production auth stub. Replace with real session/JWT validation. Until then
 * any request lacking dev headers is rejected.
 */
function readProductionAuth(_req: FastifyRequest): Actor | null {
  // TODO: visitor session validation against broker website
  // TODO: agent JWT validation against host platform
  return null;
}

/**
 * Pre-handler that resolves req.actor for every request. Doesn't reject —
 * leaves req.actor undefined if no auth is found. Routes that need a specific
 * actor type call requireVisitor / requireAgent / requireAnyAuth.
 */
async function resolveActor(req: FastifyRequest): Promise<void> {
  const actor = devAuthEnabled
    ? (readDevAuth(req) || readProductionAuth(req))
    : readProductionAuth(req);
  if (actor) req.actor = actor;
}

export async function registerAuth(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', resolveActor);
  app.log.info(
    { devAuthEnabled, env: env.NODE_ENV },
    devAuthEnabled
      ? 'Portfolio API: dev-mode header auth enabled (X-Portfolio-Auth-Type, X-Portfolio-User-Id, X-Portfolio-Agent-Id)'
      : 'Portfolio API: production auth (no header bypass)'
  );
}

/** Throw 401 if no actor (any type). */
export function requireAnyAuth(req: FastifyRequest, reply: FastifyReply): asserts req is FastifyRequest & { actor: Actor } {
  if (!req.actor) {
    void reply.code(401).send({ error: 'Unauthorized', message: 'No valid auth on request' });
    throw reply;
  }
}

/** Throw 401 if no visitor actor. */
export function requireVisitor(
  req: FastifyRequest,
  reply: FastifyReply,
): asserts req is FastifyRequest & { actor: Extract<Actor, { type: 'visitor' }> } {
  if (req.actor?.type !== 'visitor') {
    void reply.code(401).send({ error: 'Unauthorized', message: 'Visitor auth required' });
    throw reply;
  }
}

/** Throw 401 if no agent actor. */
export function requireAgent(
  req: FastifyRequest,
  reply: FastifyReply,
): asserts req is FastifyRequest & { actor: Extract<Actor, { type: 'agent' }> } {
  if (req.actor?.type !== 'agent') {
    void reply.code(401).send({ error: 'Unauthorized', message: 'Agent auth required' });
    throw reply;
  }
}
