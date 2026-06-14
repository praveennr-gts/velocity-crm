/**
 * Authentication + tenant-scope extraction.
 *
 * Production: validates a JWT issued by the host platform against its JWKS.
 * Extracts `org_id` and `agent_id` from configurable claims.
 *
 * Development: when JWT_JWKS_URL is unset, the server accepts two HEADERS
 * (X-Dev-Org-Id / X-Dev-Agent-Id) for local testing. NEVER deploy this mode
 * to production — the env validator is also configured to require JWKS in
 * the production deploy path.
 *
 * The extracted scope is attached as `request.scope` and used by every
 * route to filter queries.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env, jwtConfigured } from '../lib/env.js';

export interface RequestScope {
  orgId: string;
  agentId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    scope: RequestScope;
  }
}

// Prefer JWKS (asymmetric) when configured, fall back to symmetric secret.
const jwks = env.JWT_JWKS_URL
  ? createRemoteJWKSet(new URL(env.JWT_JWKS_URL))
  : null;
const symmetricKey = (!jwks && env.JWT_SECRET)
  ? new TextEncoder().encode(env.JWT_SECRET)
  : null;

async function extractFromJwt(req: FastifyRequest): Promise<RequestScope> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    throw req.server.httpErrors.unauthorized('Missing Bearer token');
  }
  const token = auth.slice('Bearer '.length).trim();
  const verifyOpts = { issuer: env.JWT_ISSUER || undefined, audience: env.JWT_AUDIENCE };
  const { payload } = jwks
    ? await jwtVerify(token, jwks, verifyOpts)
    : await jwtVerify(token, symmetricKey!, verifyOpts);
  const orgId   = String(payload[env.JWT_ORG_CLAIM]   ?? '');
  const agentId = String(payload[env.JWT_AGENT_CLAIM] ?? '');
  if (!orgId || !agentId) {
    throw req.server.httpErrors.unauthorized(`Missing ${env.JWT_ORG_CLAIM} or ${env.JWT_AGENT_CLAIM} claim`);
  }
  return { orgId, agentId };
}

function extractFromDevToken(req: FastifyRequest): RequestScope | null {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  try {
    const raw = Buffer.from(auth.slice('Bearer '.length).trim(), 'base64url').toString('utf8');
    const payload = JSON.parse(raw) as { orgId?: string; agentId?: string };
    if (payload.orgId && payload.agentId) return { orgId: payload.orgId, agentId: payload.agentId };
  } catch {}
  return null;
}

function extractFromDevHeaders(req: FastifyRequest): RequestScope {
  const orgId   = String(req.headers['x-dev-org-id']   ?? '');
  const agentId = String(req.headers['x-dev-agent-id'] ?? '');
  if (!orgId || !agentId) {
    throw req.server.httpErrors.unauthorized(
      'Dev mode: send X-Dev-Org-Id and X-Dev-Agent-Id headers, or configure JWT_JWKS_URL for production auth.'
    );
  }
  return { orgId, agentId };
}

export async function registerAuth(fastify: FastifyInstance): Promise<void> {
  fastify.decorateRequest('scope', null as unknown as RequestScope);

  fastify.addHook('preHandler', async (req, reply) => {
    // Skip auth on public endpoints. /events handles its own auth via
    // query params because browser EventSource can't send custom headers.
    if (req.url === '/health' || req.url === '/') return;
    if (req.url === '/events' || req.url.startsWith('/events?')) return;
    // /music/* serves background music MP3s used by social-post videos.
    // Public so Shotstack render workers (and the browser <audio>
    // element in the composer preview) can fetch without our headers.
    // Static-asset route; can't carry sensitive data.
    if (req.url.startsWith('/music/')) return;
    // /voice-samples/* serves pre-rendered short voice previews (one
    // per neural voice) so the agent can audition voices on dropdown
    // change without burning Azure quota every time. Same reasoning
    // as /music — public static asset, no sensitive data.
    if (req.url.startsWith('/voice-samples/')) return;
    // /renders/* serves the rendered social-post MP4s. Public because
    // the platforms' own servers fetch the video by URL (Meta PULL,
    // TikTok FILE_UPLOAD download) and CANNOT send our auth headers.
    // The single ngrok tunnel points at the API (it has to, for the
    // OAuth callbacks), so the API — not nginx — must serve these
    // publicly through that tunnel. Path-traversal guarded in the route
    // handler; static media, no sensitive data.
    if (req.url.startsWith('/renders/')) return;
    // Shotstack render webhook. Their stage tier doesn't sign callbacks,
    // so the route is unauthenticated by design. Production hardening
    // will swap to a shared-secret header check inside the route handler.
    if (req.url === '/social-renders/callback') return;
    // OAuth start + callback. Browser navigates here directly (full
    // page redirect, NOT an XHR), so it can't send our auth headers.
    // The /start handler accepts org_id + agent_id as query params and
    // bakes them into the state token; the /callback handler reads them
    // back from state. State token is signed + single-use so this is
    // safe even without preHandler auth.
    //
    // Only the browser-nav redirect endpoints (.../start, .../callback)
    // bypass auth. The Google server-side flow exposes XHR endpoints
    // (/oauth/google/exchange, /oauth/google/token) called from the
    // authenticated CRM — those MUST be scoped, so don't blanket-bypass
    // everything under /oauth/.
    {
      const oauthPath = req.url.split('?')[0] ?? '';
      if (oauthPath.startsWith('/oauth/') &&
          (oauthPath.endsWith('/start') || oauthPath.endsWith('/callback'))) {
        return;
      }
    }

    // Allow routes to opt out of auth (e.g. POST /auth/login).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((req.routeOptions as any)?.config?.skipAuth) return;

    req.scope = jwtConfigured
      ? await extractFromJwt(req)
      : extractFromDevToken(req) ?? extractFromDevHeaders(req);
  });

  const mode = jwks ? 'jwt-jwks'
             : symmetricKey ? 'jwt-symmetric'
             : 'dev-headers';
  fastify.log.info(
    mode !== 'dev-headers'
      ? { mode, issuer: env.JWT_ISSUER }
      : { mode, warning: 'NEVER use in production' },
    'Auth middleware registered'
  );
}
