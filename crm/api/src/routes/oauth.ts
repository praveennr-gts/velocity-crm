/**
 * OAuth flow routes.
 *
 *   GET /oauth/<platform>/start    — agent clicked Connect; issue state,
 *                                    redirect to platform consent screen
 *   GET /oauth/<platform>/callback — platform redirected user back with code;
 *                                    exchange for tokens, upsert account row,
 *                                    redirect to return_to
 *
 * The state parameter (lib/oauth-state.ts) prevents CSRF; the auth
 * middleware ensures the callback runs in the authenticated agent's
 * session and we cross-check the state's bound agent_id matches.
 *
 * Phase A implements Meta (instagram + facebook share creds). Other
 * platforms follow the same shape — one /start + /callback pair per
 * platform OAuth flow, since each platform's exchange + business-asset
 * discovery is platform-specific.
 *
 * ── Meta Graph API flow ──────────────────────────────────────────────────
 *
 *   1. /oauth/meta/start
 *      Redirect agent's browser to:
 *        https://www.facebook.com/v21.0/dialog/oauth?
 *          client_id=<META_APP_ID>
 *          &redirect_uri=<META_REDIRECT_URI>
 *          &state=<our token>
 *          &scope=<comma list>
 *
 *      Scopes for IG Reels publishing:
 *        - instagram_basic
 *        - instagram_content_publish
 *        - pages_show_list
 *        - pages_read_engagement
 *        - business_management
 *
 *   2. Agent grants → Meta redirects back with ?code=<short-lived code>&state=<our token>
 *
 *   3. /oauth/meta/callback
 *      a. Consume state, verify agent_id matches the session
 *      b. Exchange short-lived code for short-lived access token (1hr)
 *         via /v21.0/oauth/access_token
 *      c. Exchange short-lived token for long-lived (60d) token via
 *         /v21.0/oauth/access_token?grant_type=fb_exchange_token
 *      d. Fetch the user's Pages: /v21.0/me/accounts
 *         For each page that has an instagram_business_account:
 *           - Get the IG user id
 *           - Get the page access token (long-lived, no expiry)
 *           - Upsert into social_accounts with metadata.ig_user_id +
 *             metadata.page_id + metadata.page_access_token
 *      e. Redirect to return_to with ?connected=meta&account=<id>
 *
 *      Phase A connects ALL accessible IG Business accounts the agent
 *      grants. The UI lets them disconnect any they didn't want.
 *      Per-page-picker UI lands later if agents start asking.
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { encryptToken, encryptTokenOrNull } from '../lib/oauth-tokens.js';
import { issueState, consumeState } from '../lib/oauth-state.js';

const META_GRAPH_VERSION = 'v21.0';

/** Scopes the agent must grant for the publish flow to work. Order
 *  doesn't matter to Meta; listed in audience-relevance order so the
 *  consent screen reads coherently to the agent. */
const META_OAUTH_SCOPES = [
  'instagram_basic',
  'instagram_content_publish',
  'pages_show_list',
  'pages_read_engagement',
  'business_management',
].join(',');

const StartQuery = z.object({
  /** Where to send the agent after the callback completes (the
   *  Connected Accounts page in the CRM, typically). Validated
   *  as a safe URL on a configurable allowlist to prevent
   *  open-redirect abuse. */
  return_to: z.string().min(1).max(2048).optional(),
});

const CallbackQuery = z.object({
  code:              z.string().min(1).max(2048).optional(),
  state:             z.string().min(1).max(512).optional(),
  // Meta's error response when the user cancels at the consent screen.
  error:             z.string().optional(),
  error_reason:      z.string().optional(),
  error_description: z.string().optional(),
});

export async function oauthRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── Meta: start ─────────────────────────────────────────────────────
  f.get('/oauth/meta/start', { schema: { querystring: StartQuery } }, async (req, reply) => {
    if (!process.env.META_APP_ID || !process.env.META_REDIRECT_URI) {
      return reply.serviceUnavailable(
        'Meta OAuth is not configured. Set META_APP_ID + META_APP_SECRET + META_REDIRECT_URI in the API environment.',
      );
    }
    const { orgId, agentId } = req.scope;
    const returnTo = sanitizeReturnTo(req.query.return_to);

    const stateToken = await issueState({
      agentId, orgId, platform: 'meta', returnTo,
    });

    const url = new URL(`https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`);
    url.searchParams.set('client_id',    process.env.META_APP_ID);
    url.searchParams.set('redirect_uri', process.env.META_REDIRECT_URI);
    url.searchParams.set('state',        stateToken);
    url.searchParams.set('scope',        META_OAUTH_SCOPES);
    url.searchParams.set('response_type', 'code');

    return reply.redirect(url.toString());
  });

  // ─── Meta: callback ──────────────────────────────────────────────────
  f.get('/oauth/meta/callback', { schema: { querystring: CallbackQuery } }, async (req, reply) => {
    if (!process.env.META_APP_ID || !process.env.META_APP_SECRET || !process.env.META_REDIRECT_URI) {
      return reply.serviceUnavailable('Meta OAuth is not configured.');
    }

    // The agent might cancel the consent screen; Meta sends ?error=...
    if (req.query.error) {
      const msg = req.query.error_description ?? req.query.error_reason ?? req.query.error;
      return redirectWithError(reply, '/connected-accounts.html', `Meta connection cancelled: ${msg}`);
    }

    if (!req.query.code || !req.query.state) {
      return reply.badRequest('Missing code or state on Meta callback');
    }

    // 1. Verify state token (CSRF + replay protection)
    const statePayload = await consumeState(req.query.state);
    if (!statePayload || statePayload.platform !== 'meta') {
      return reply.forbidden('Invalid or expired OAuth state. Please start the connection again.');
    }
    // Cross-check: the agent who initiated the OAuth must be the one
    // completing it. Without this an attacker could complete an OAuth
    // they didn't start.
    if (statePayload.agentId !== req.scope.agentId || statePayload.orgId !== req.scope.orgId) {
      return reply.forbidden('OAuth state was issued for a different session.');
    }

    // 2. Exchange code for short-lived user access token
    let userToken: string;
    try {
      userToken = await exchangeMetaCode({
        code:        req.query.code,
        redirectUri: process.env.META_REDIRECT_URI,
        appId:       process.env.META_APP_ID,
        appSecret:   process.env.META_APP_SECRET,
      });
    } catch (err: unknown) {
      req.log.error({ err }, 'meta code exchange failed');
      const msg = err instanceof Error ? err.message : 'unknown';
      return redirectWithError(reply, statePayload.returnTo, `Token exchange failed: ${msg}`);
    }

    // 3. Exchange short-lived token for long-lived (60d) user token
    let longLivedToken: string;
    let userTokenExpiresAt: Date | null;
    try {
      const longLived = await exchangeForLongLivedUserToken({
        shortToken: userToken,
        appId:      process.env.META_APP_ID,
        appSecret:  process.env.META_APP_SECRET,
      });
      longLivedToken = longLived.accessToken;
      userTokenExpiresAt = longLived.expiresAt;
    } catch (err: unknown) {
      req.log.error({ err }, 'meta long-lived token exchange failed');
      const msg = err instanceof Error ? err.message : 'unknown';
      return redirectWithError(reply, statePayload.returnTo, `Token upgrade failed: ${msg}`);
    }

    // 4. Discover the user's IG-Business-attached Facebook Pages
    let pages: MetaPage[];
    try {
      pages = await fetchMetaPagesWithIg(longLivedToken);
    } catch (err: unknown) {
      req.log.error({ err }, 'meta pages discovery failed');
      const msg = err instanceof Error ? err.message : 'unknown';
      return redirectWithError(reply, statePayload.returnTo, `Page discovery failed: ${msg}`);
    }

    if (pages.length === 0) {
      return redirectWithError(
        reply,
        statePayload.returnTo,
        'No Instagram Business accounts found on any of your Facebook Pages. ' +
        'You need an Instagram Business account linked to a Facebook Page you admin.',
      );
    }

    // 5. Upsert one social_accounts row per IG account discovered.
    const connectedIds: string[] = [];
    for (const page of pages) {
      const existing = await db.select().from(schema.socialAccounts).where(and(
        eq(schema.socialAccounts.orgId, req.scope.orgId),
        eq(schema.socialAccounts.agentId, req.scope.agentId),
        eq(schema.socialAccounts.platform, 'instagram'),
        eq(schema.socialAccounts.externalAccountId, page.igUserId),
        isNull(schema.socialAccounts.deletedAt),
      )).limit(1);

      const tokenExpiresAt = null;  // Page tokens are non-expiring
      const accessTokenEnc = encryptToken(page.pageAccessToken);
      const refreshTokenEnc = encryptTokenOrNull(null);
      const metadata = {
        ig_user_id:        page.igUserId,
        ig_username:       page.igUsername,
        page_id:           page.pageId,
        page_name:         page.pageName,
        // Store the user token too in case we need to re-fetch pages later
        // (e.g., user added a new IG account after initial connect).
        user_token_enc:    encryptToken(longLivedToken),
        user_token_expires_at: userTokenExpiresAt ? userTokenExpiresAt.toISOString() : null,
      };
      const scopes = META_OAUTH_SCOPES.split(',');

      if (existing.length > 0) {
        const before = existing[0]!;
        const [updated] = await db.update(schema.socialAccounts).set({
          accountLabel:     page.igUsername ?? page.pageName,
          accountAvatarUrl: page.igProfilePicture ?? null,
          accessToken:      accessTokenEnc,
          refreshToken:     refreshTokenEnc,
          tokenExpiresAt,
          scopes,
          metadata,
          connectedAt:      new Date(),
          disconnectedAt:   null,
        }).where(eq(schema.socialAccounts.id, before.id)).returning();
        if (updated) {
          connectedIds.push(updated.id);
          await recordAudit({
            request: req,
            action: 'reconnect',
            entityType: 'social_account',
            entityId: updated.id,
            before,
            after: updated,
          });
        }
      } else {
        const [created] = await db.insert(schema.socialAccounts).values({
          orgId:             req.scope.orgId,
          agentId:           req.scope.agentId,
          platform:          'instagram',
          externalAccountId: page.igUserId,
          accountLabel:      page.igUsername ?? page.pageName,
          accountAvatarUrl:  page.igProfilePicture ?? null,
          accessToken:       accessTokenEnc,
          refreshToken:      refreshTokenEnc,
          tokenExpiresAt,
          scopes,
          metadata,
        }).returning();
        if (created) {
          connectedIds.push(created.id);
          await recordAudit({
            request: req,
            action: 'connect',
            entityType: 'social_account',
            entityId: created.id,
            after: created,
          });
        }
      }
    }

    // 6. Redirect back to the page that initiated the OAuth.
    const returnUrl = new URL(statePayload.returnTo, getOriginFromRequest(req));
    returnUrl.searchParams.set('connected', 'meta');
    returnUrl.searchParams.set('count', String(connectedIds.length));
    return reply.redirect(returnUrl.toString());
  });
}

// ── Helpers ──────────────────────────────────────────────────────────────

/**
 * Validate the return_to URL to prevent open-redirect attacks. The OAuth
 * callback must not redirect to attacker-controlled URLs.
 *
 * Allowlist:
 *   - Relative URLs starting with '/' (same-origin)
 *   - Default fallback if unset or invalid: '/connected-accounts.html'
 */
function sanitizeReturnTo(input: string | undefined): string {
  if (!input) return '/connected-accounts.html';
  // Same-origin path. Reject anything that looks absolute, protocol-relative,
  // or contains a host. Only single-leading '/' is allowed.
  if (!input.startsWith('/') || input.startsWith('//')) return '/connected-accounts.html';
  // Defense against URL encoding tricks that smuggle in a host.
  try {
    const probe = new URL(input, 'http://example.local');
    if (probe.host !== 'example.local') return '/connected-accounts.html';
    return probe.pathname + probe.search + probe.hash;
  } catch {
    return '/connected-accounts.html';
  }
}

function getOriginFromRequest(req: FastifyRequest): string {
  // Use the proxy-forwarded host if present (trustProxy is on in server.ts).
  const proto = req.headers['x-forwarded-proto'] ?? req.protocol ?? 'http';
  const host  = req.headers['x-forwarded-host']  ?? req.headers.host;
  return `${proto}://${host}`;
}

function redirectWithError(reply: FastifyReply, returnTo: string, message: string): FastifyReply {
  // Build the return URL safely (allowlisted earlier in the flow).
  const safePath = returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/connected-accounts.html';
  const url = new URL(safePath, 'http://placeholder.local');
  url.searchParams.set('connect_error', message);
  // Strip the placeholder host; reply.redirect handles same-origin.
  return reply.redirect(url.pathname + url.search);
}

// ── Meta Graph API helpers ───────────────────────────────────────────────

async function exchangeMetaCode(args: {
  code:        string;
  redirectUri: string;
  appId:       string;
  appSecret:   string;
}): Promise<string> {
  const url = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`);
  url.searchParams.set('client_id',     args.appId);
  url.searchParams.set('client_secret', args.appSecret);
  url.searchParams.set('redirect_uri',  args.redirectUri);
  url.searchParams.set('code',          args.code);
  const res = await fetch(url);
  const body = (await res.json().catch(() => ({}))) as
    | { access_token: string; expires_in?: number; token_type?: string }
    | { error: { message?: string; code?: number } };
  if ('error' in body) {
    throw new Error(`Meta code exchange: ${body.error?.message ?? 'unknown'}`);
  }
  if (!res.ok || !('access_token' in body)) {
    throw new Error(`Meta code exchange returned HTTP ${res.status}`);
  }
  return body.access_token;
}

async function exchangeForLongLivedUserToken(args: {
  shortToken: string;
  appId:      string;
  appSecret:  string;
}): Promise<{ accessToken: string; expiresAt: Date | null }> {
  const url = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token`);
  url.searchParams.set('grant_type',        'fb_exchange_token');
  url.searchParams.set('client_id',         args.appId);
  url.searchParams.set('client_secret',     args.appSecret);
  url.searchParams.set('fb_exchange_token', args.shortToken);
  const res = await fetch(url);
  const body = (await res.json().catch(() => ({}))) as
    | { access_token: string; expires_in?: number }
    | { error: { message?: string } };
  if ('error' in body) {
    throw new Error(`Meta long-lived exchange: ${body.error?.message ?? 'unknown'}`);
  }
  if (!res.ok || !('access_token' in body)) {
    throw new Error(`Meta long-lived exchange returned HTTP ${res.status}`);
  }
  const expiresAt = body.expires_in ? new Date(Date.now() + body.expires_in * 1000) : null;
  return { accessToken: body.access_token, expiresAt };
}

interface MetaPage {
  pageId:           string;
  pageName:         string;
  pageAccessToken:  string;
  igUserId:         string;
  igUsername:       string | null;
  igProfilePicture: string | null;
}

async function fetchMetaPagesWithIg(userAccessToken: string): Promise<MetaPage[]> {
  // Step A: list pages the user admins
  const pagesUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/me/accounts`);
  pagesUrl.searchParams.set('fields', 'id,name,access_token,instagram_business_account');
  pagesUrl.searchParams.set('access_token', userAccessToken);
  const pagesRes = await fetch(pagesUrl);
  const pagesBody = (await pagesRes.json().catch(() => ({}))) as {
    data?: Array<{
      id: string;
      name: string;
      access_token: string;
      instagram_business_account?: { id: string };
    }>;
    error?: { message?: string };
  };
  if (pagesBody.error) throw new Error(`me/accounts: ${pagesBody.error.message}`);
  if (!pagesRes.ok || !pagesBody.data) throw new Error(`me/accounts HTTP ${pagesRes.status}`);

  const out: MetaPage[] = [];
  // Step B: for each page that has an IG business account, fetch IG details
  for (const page of pagesBody.data) {
    if (!page.instagram_business_account) continue;
    const igUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${page.instagram_business_account.id}`);
    igUrl.searchParams.set('fields', 'username,profile_picture_url');
    igUrl.searchParams.set('access_token', page.access_token);  // page token, not user token
    const igRes = await fetch(igUrl);
    const igBody = (await igRes.json().catch(() => ({}))) as
      | { username?: string; profile_picture_url?: string }
      | { error: { message?: string } };
    const igUsername       = ('username' in igBody) ? igBody.username ?? null : null;
    const igProfilePicture = ('profile_picture_url' in igBody) ? igBody.profile_picture_url ?? null : null;
    out.push({
      pageId:           page.id,
      pageName:         page.name,
      pageAccessToken:  page.access_token,
      igUserId:         page.instagram_business_account.id,
      igUsername,
      igProfilePicture,
    });
  }
  return out;
}
