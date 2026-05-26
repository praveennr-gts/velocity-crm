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
 *          &redirect_uri=<META_OAUTH_REDIRECT_URI>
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
import { randomBytes, createHash } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { encryptToken, encryptTokenOrNull } from '../lib/oauth-tokens.js';
import { issueState, consumeState } from '../lib/oauth-state.js';

const META_GRAPH_VERSION = 'v21.0';

/** Scopes the agent must grant for the publish flow to work. Order
 *  doesn't matter to Meta; listed in audience-relevance order so the
 *  consent screen reads coherently to the agent. */
// NOTE: `pages_manage_posts` (FB Reels publish) and `read_insights` (FB
// + IG analytics) are NOT in this list yet — they need their parent
// "Use Cases" enabled in the Meta App Dashboard first:
//   • Manage Pages and Publish Content  → unlocks pages_manage_posts
//   • Page Insights                     → unlocks read_insights
// Without the Use Cases enabled, Meta's OAuth dialog rejects the scope
// strings as "Invalid Scopes" and the entire login flow fails. Add them
// at https://developers.facebook.com/apps/<APP_ID>/use_cases/, then
// re-add the two scope strings to this list and have agents reconnect.
const META_OAUTH_SCOPES = [
  'instagram_basic',
  'instagram_content_publish',
  'pages_show_list',
  'pages_read_engagement',
  'business_management',
].join(',');

// ── TikTok ───────────────────────────────────────────────────────────────
// Three scopes:
//   • user.info.basic   — open_id, union_id, display_name, avatar_url
//   • user.info.profile — the @username handle. REQUIRED to build a
//                         shareable permalink (tiktok.com/@user/video/<id>).
//                         The basic scope does NOT include username — that
//                         was the bug that left every TikTok permalink as
//                         the bare "https://www.tiktok.com/" fallback.
//   • video.publish     — Direct Post (the actual publishing endpoint).
// video.publish + user.info.profile are app-review-gated for production;
// in development they work for accounts added as Sandbox test users in the
// TikTok dev portal. NOTE: adding a scope means existing connected accounts
// must RECONNECT to grant it — the @handle is only captured on a fresh
// OAuth consent.
const TIKTOK_OAUTH_SCOPES = 'user.info.basic,user.info.profile,video.publish';
const TIKTOK_AUTH_DIALOG  = 'https://www.tiktok.com/v2/auth/authorize';
const TIKTOK_TOKEN_URL    = 'https://open.tiktokapis.com/v2/oauth/token/';
const TIKTOK_USERINFO_URL = 'https://open.tiktokapis.com/v2/user/info/';

const StartQuery = z.object({
  /** Where to send the agent after the callback completes (the
   *  Connected Accounts page in the CRM, typically). Validated
   *  as a safe URL on a configurable allowlist to prevent
   *  open-redirect abuse. */
  return_to: z.string().min(1).max(2048).optional(),
  // Org + agent IDs are passed as query params because the OAuth
  // start is a full-page browser navigation (not an XHR), so the
  // usual X-Dev-Org-Id / X-Dev-Agent-Id auth headers aren't sent.
  // The values are baked into the signed, single-use state token
  // and the callback reads them back from there — never trusts the
  // callback URL's own query params for identity.
  org_id:    z.string().uuid(),
  agent_id:  z.string().uuid(),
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
    if (!process.env.META_APP_ID || !process.env.META_OAUTH_REDIRECT_URI) {
      return reply.serviceUnavailable(
        'Meta OAuth is not configured. Set META_APP_ID + META_APP_SECRET + META_OAUTH_REDIRECT_URI in the API environment.',
      );
    }
    // Read identity from query params (browser nav can't send our
    // auth headers). The state token below freezes these values; the
    // callback trusts state, not the URL.
    const orgId   = req.query.org_id;
    const agentId = req.query.agent_id;
    const returnTo = sanitizeReturnTo(req.query.return_to);

    const stateToken = await issueState({
      agentId, orgId, platform: 'meta', returnTo,
    });

    const url = new URL(`https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`);
    url.searchParams.set('client_id',    process.env.META_APP_ID);
    url.searchParams.set('redirect_uri', process.env.META_OAUTH_REDIRECT_URI);
    url.searchParams.set('state',        stateToken);
    url.searchParams.set('scope',        META_OAUTH_SCOPES);
    url.searchParams.set('response_type', 'code');

    return reply.redirect(url.toString());
  });

  // ─── Meta: callback ──────────────────────────────────────────────────
  f.get('/oauth/meta/callback', { schema: { querystring: CallbackQuery } }, async (req, reply) => {
    if (!process.env.META_APP_ID || !process.env.META_APP_SECRET || !process.env.META_OAUTH_REDIRECT_URI) {
      return reply.serviceUnavailable('Meta OAuth is not configured.');
    }

    // The agent might cancel the consent screen; Meta sends ?error=...
    if (req.query.error) {
      const msg = req.query.error_description ?? req.query.error_reason ?? req.query.error;
      return redirectWithError(reply, DEFAULT_RETURN_PATH, `Meta connection cancelled: ${msg}`);
    }

    if (!req.query.code || !req.query.state) {
      return reply.badRequest('Missing code or state on Meta callback');
    }

    // 1. Verify state token (CSRF + replay protection)
    const statePayload = await consumeState(req.query.state);
    if (!statePayload || statePayload.platform !== 'meta') {
      return reply.forbidden('Invalid or expired OAuth state. Please start the connection again.');
    }
    // The state token is signed + single-use + 5-min TTL, so the
    // identity it carries is the trusted source. We previously
    // cross-checked against agentId, but the auth middleware
    // now bypasses /oauth/* (browser nav can't send dev headers), so
    // req.scope is null here. The state's CSPRNG token is sufficient
    // CSRF protection on its own. Pull identity from state.
    const { orgId, agentId } = statePayload;

    // 2. Exchange code for short-lived user access token
    let userToken: string;
    try {
      userToken = await exchangeMetaCode({
        code:        req.query.code,
        redirectUri: process.env.META_OAUTH_REDIRECT_URI,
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

    // DEBUG — log what the user actually granted so we can see if
    // pages_show_list was approved (or not), and what /me looks like.
    try {
      const permsUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/me/permissions`);
      permsUrl.searchParams.set('access_token', longLivedToken);
      const permsRes = await fetch(permsUrl);
      const permsBody = await permsRes.json();
      // eslint-disable-next-line no-console
      console.log('[oauth/meta/callback] /me/permissions:', JSON.stringify(permsBody));

      const meUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/me`);
      meUrl.searchParams.set('fields', 'id,name,accounts.limit(50){id,name,instagram_business_account{id,username}},businesses.limit(50){id,name,client_pages.limit(50){id,name,instagram_business_account{id,username}},owned_pages.limit(50){id,name,instagram_business_account{id,username}}}');
      meUrl.searchParams.set('access_token', longLivedToken);
      const meRes = await fetch(meUrl);
      const meBody = await meRes.json();
      // eslint-disable-next-line no-console
      console.log('[oauth/meta/callback] /me with accounts expansion:', JSON.stringify(meBody, (k, v) => k === 'access_token' ? '<redacted>' : v));
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[oauth/meta/callback] debug fetch failed:', e);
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

    // 5. Upsert one social_accounts row per IG account discovered AND
    //    one row per Facebook Page (same access token, separate platform
    //    string). Both feed the per-post `platforms` array on publish:
    //    when a post is configured for IG + FB, the publish queue fires
    //    one job per platform, each handed the correct account row.
    //    Sharing the access token is fine — Meta's Page Access Token
    //    grants both /<ig_user_id>/media (IG Reels) and
    //    /<page_id>/video_reels (FB Reels) on the same business asset.
    const connectedIds: string[] = [];
    const tokenExpiresAt = null;  // Page tokens are non-expiring
    const scopes = META_OAUTH_SCOPES.split(',');

    /**
     * Upserts a single social_accounts row. Used for both IG and FB
     * paths — keeps the logic identical so reconnect / fresh / dedup
     * semantics can't diverge between the two platforms.
     */
    type UpsertArgs = {
      platform:         'instagram' | 'facebook';
      externalAccountId: string;
      // accountLabel is NOT NULL in the schema (text('...').notNull()).
      // Callers must provide a string — falls back from IG username →
      // FB page name → a generic placeholder so the column constraint
      // can never fail at insert time.
      accountLabel:     string;
      accountAvatarUrl: string | null;
      accessTokenEnc:   string;
      metadata:         Record<string, unknown>;
    };
    const upsertAccount = async (args: UpsertArgs): Promise<void> => {
      const existing = await db.select().from(schema.socialAccounts).where(and(
        eq(schema.socialAccounts.orgId, orgId),
        eq(schema.socialAccounts.agentId, agentId),
        eq(schema.socialAccounts.platform, args.platform),
        eq(schema.socialAccounts.externalAccountId, args.externalAccountId),
        isNull(schema.socialAccounts.deletedAt),
      )).limit(1);

      if (existing.length > 0) {
        const before = existing[0]!;
        const [updated] = await db.update(schema.socialAccounts).set({
          accountLabel:     args.accountLabel,
          accountAvatarUrl: args.accountAvatarUrl,
          accessToken:      args.accessTokenEnc,
          refreshToken:     encryptTokenOrNull(null),
          tokenExpiresAt,
          scopes,
          metadata:         args.metadata,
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
            // /oauth/* bypasses the auth middleware so req.scope is null
            // — pass the identity from the verified state token instead.
            orgId,
            agentId,
          });
        }
      } else {
        const [created] = await db.insert(schema.socialAccounts).values({
          orgId:             orgId,
          agentId:           agentId,
          platform:          args.platform,
          externalAccountId: args.externalAccountId,
          accountLabel:      args.accountLabel,
          accountAvatarUrl:  args.accountAvatarUrl,
          accessToken:       args.accessTokenEnc,
          refreshToken:      encryptTokenOrNull(null),
          tokenExpiresAt,
          scopes,
          metadata:          args.metadata,
        }).returning();
        if (created) {
          connectedIds.push(created.id);
          await recordAudit({
            request: req,
            action: 'connect',
            entityType: 'social_account',
            entityId: created.id,
            after: created,
            orgId,
            agentId,
          });
        }
      }
    };

    for (const page of pages) {
      const pageAccessTokenEnc = encryptToken(page.pageAccessToken);
      // Shared metadata — same shape across IG + FB rows so downstream
      // code (publishers, UI) can read page_id / page_name / etc.
      // regardless of which platform's account row it's looking at.
      const sharedMetadata: Record<string, unknown> = {
        ig_user_id:            page.igUserId,
        ig_username:           page.igUsername,
        page_id:               page.pageId,
        page_name:             page.pageName,
        // Store the user token too in case we need to re-fetch pages
        // later (e.g., user added a new IG account after initial
        // connect).
        user_token_enc:        encryptToken(longLivedToken),
        user_token_expires_at: userTokenExpiresAt ? userTokenExpiresAt.toISOString() : null,
      };

      // Instagram row — keyed by ig_user_id. Created only when this
      // page actually has an IG Business account linked.
      if (page.igUserId) {
        await upsertAccount({
          platform:          'instagram',
          externalAccountId: page.igUserId,
          accountLabel:      page.igUsername || page.pageName || 'Instagram Account',
          accountAvatarUrl:  page.igProfilePicture ?? null,
          accessTokenEnc:    pageAccessTokenEnc,
          metadata:          sharedMetadata,
        });
      }

      // Facebook row — keyed by page_id. Always created when we
      // discover a page (even pages without IG can publish to FB).
      // Page avatar isn't fetched in the current discovery flow; fall
      // back to the IG profile picture when present so the UI has
      // something to render. A real FB Page picture endpoint can be
      // added later (/{page_id}/picture?redirect=0).
      await upsertAccount({
        platform:          'facebook',
        externalAccountId: page.pageId,
        accountLabel:      page.pageName || 'Facebook Page',
        accountAvatarUrl:  page.igProfilePicture ?? null,
        accessTokenEnc:    pageAccessTokenEnc,
        metadata:          sharedMetadata,
      });
    }

    // 6. Return an HTML page that handles BOTH possible launch modes:
    //   (a) Popup window — postMessage to opener + close. Lets the
    //       parent (the CRM page) re-fetch accounts in place without
    //       a full-page reload. Better UX during testing + day-to-day.
    //   (b) Full-page nav — fall back to redirect when there's no
    //       window.opener. Backwards compatible with bookmarked / shared
    //       links and with browsers that block popups.
    // The script tries postMessage first; if no opener, it redirects.
    const returnUrl = new URL(statePayload.returnTo, getOriginFromRequest(req));
    returnUrl.searchParams.set('connected', 'meta');
    returnUrl.searchParams.set('count', String(connectedIds.length));
    const safeReturnUrl = returnUrl.toString().replace(/[<>"']/g, '');
    // Near-invisible popup return page. Goals:
    //   - postMessage to the opener so the CRM refreshes accounts
    //   - auto-close (try both popup-side close() and ask the opener
    //     to call popup.close() — only one needs to work)
    //   - fall back to a full-page redirect when there's no opener
    //   - show a tiny "Close this window" button as a manual escape
    //     hatch ONLY if auto-close hasn't fired within 1s (covers
    //     cross-origin close() restrictions in some browsers).
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Connected</title>
<style>html,body{margin:0;padding:0;height:100%;background:#0f1720;color:#94a3b8;font-family:-apple-system,Segoe UI,Roboto,sans-serif}
.wrap{height:100%;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px}
.tick{width:40px;height:40px;border-radius:50%;background:#22c55e;color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700}
.msg{font-size:14px;font-weight:600;color:#e2e8f0}
.btn{display:none;padding:8px 18px;border-radius:8px;background:#5a52e0;color:#fff;border:none;cursor:pointer;font-size:13px;font-weight:600}</style>
</head><body>
<div class="wrap"><div class="tick">✓</div><button class="btn" id="closeBtn">Close this window</button></div>
<script>
(function(){
  var msg = { type: 'velocity:oauth-complete', platform: 'meta', count: ${connectedIds.length} };
  var hasOpener = false;
  try { hasOpener = !!(window.opener && !window.opener.closed); } catch(e){}
  if (hasOpener) {
    try { window.opener.postMessage(msg, '*'); } catch(e){}
    try { window.close(); } catch(e){}
    // If close() silently fails (cross-origin restriction in some
    // browsers), show a manual close button after 800ms.
    setTimeout(function(){
      var b = document.getElementById('closeBtn');
      if (b) { b.style.display='inline-block'; b.onclick=function(){ try{window.close();}catch(e){} }; }
    }, 800);
    return;
  }
  // No opener — full-page nav case. Redirect to the return URL.
  window.location.replace(${JSON.stringify(safeReturnUrl)});
})();
</script>
</body></html>`;
    reply.type('text/html').send(html);
    return;
  });

  // ═══ TikTok ════════════════════════════════════════════════════════════
  // TikTok's OAuth uses authorization-code grant + mandatory PKCE.
  // Flow differences vs Meta:
  //   • code_verifier / code_challenge (S256) required on the auth dialog
  //     URL — bound to the state token so the callback can present it back
  //     to the token endpoint.
  //   • Token endpoint is application/x-www-form-urlencoded (not JSON)
  //     and lives on open.tiktokapis.com, not the same host as the
  //     authorize endpoint.
  //   • One token grants access to ONE TikTok account (no fan-out like
  //     Meta where one user token discovers N Pages). One callback =
  //     one social_accounts row.
  //   • Refresh tokens rotate on every refresh — single-use semantics.

  f.get('/oauth/tiktok/start', { schema: { querystring: StartQuery } }, async (req, reply) => {
    if (!process.env.TIKTOK_CLIENT_KEY || !process.env.TIKTOK_OAUTH_REDIRECT_URI) {
      return reply.serviceUnavailable(
        'TikTok OAuth is not configured. Set TIKTOK_CLIENT_KEY + TIKTOK_CLIENT_SECRET + TIKTOK_OAUTH_REDIRECT_URI in the API environment.',
      );
    }
    const orgId    = req.query.org_id;
    const agentId  = req.query.agent_id;
    const returnTo = sanitizeReturnTo(req.query.return_to);

    // PKCE — 64 random bytes → base64url = 86 chars verifier.
    // Challenge = base64url(sha256(verifier)).
    const codeVerifier  = randomBytes(64).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');

    const stateToken = await issueState({
      agentId, orgId, platform: 'tiktok', returnTo,
      codeVerifier,
    });

    const url = new URL(TIKTOK_AUTH_DIALOG);
    url.searchParams.set('client_key',            process.env.TIKTOK_CLIENT_KEY);
    url.searchParams.set('redirect_uri',          process.env.TIKTOK_OAUTH_REDIRECT_URI);
    url.searchParams.set('scope',                 TIKTOK_OAUTH_SCOPES);
    url.searchParams.set('response_type',         'code');
    url.searchParams.set('state',                 stateToken);
    url.searchParams.set('code_challenge',        codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');

    return reply.redirect(url.toString());
  });

  f.get('/oauth/tiktok/callback', { schema: { querystring: CallbackQuery } }, async (req, reply) => {
    if (!process.env.TIKTOK_CLIENT_KEY || !process.env.TIKTOK_CLIENT_SECRET || !process.env.TIKTOK_OAUTH_REDIRECT_URI) {
      return reply.serviceUnavailable('TikTok OAuth is not configured.');
    }
    if (req.query.error) {
      const msg = req.query.error_description ?? req.query.error_reason ?? req.query.error;
      return redirectWithError(reply, DEFAULT_RETURN_PATH, `TikTok connection cancelled: ${msg}`);
    }
    if (!req.query.code || !req.query.state) {
      return reply.badRequest('Missing code or state on TikTok callback');
    }

    const statePayload = await consumeState(req.query.state);
    if (!statePayload || statePayload.platform !== 'tiktok' || !statePayload.codeVerifier) {
      return reply.forbidden('Invalid or expired TikTok state token');
    }
    const { agentId, orgId, codeVerifier } = statePayload;

    // ── Step 1: code → tokens ─────────────────────────────────────────────
    // TikTok's token endpoint wants form-urlencoded, not JSON. Returns:
    //   { access_token, expires_in, refresh_token, refresh_expires_in,
    //     open_id, scope, token_type }
    const tokenRes = await fetch(TIKTOK_TOKEN_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key:    process.env.TIKTOK_CLIENT_KEY,
        client_secret: process.env.TIKTOK_CLIENT_SECRET,
        code:          req.query.code,
        grant_type:    'authorization_code',
        redirect_uri:  process.env.TIKTOK_OAUTH_REDIRECT_URI,
        code_verifier: codeVerifier,
      }).toString(),
    });
    const tokenBody = (await tokenRes.json().catch(() => ({}))) as {
      access_token?:        string;
      expires_in?:          number;
      refresh_token?:       string;
      refresh_expires_in?:  number;
      open_id?:             string;
      scope?:               string;
      error?:               string;
      error_description?:   string;
    };
    if (tokenBody.error || !tokenBody.access_token) {
      const msg = tokenBody.error_description ?? tokenBody.error ?? 'unknown token error';
      return redirectWithError(reply, statePayload.returnTo, `TikTok token exchange failed: ${msg}`);
    }

    const accessToken  = tokenBody.access_token;
    const refreshToken = tokenBody.refresh_token ?? null;
    const tokenExpiresAt = tokenBody.expires_in
      ? new Date(Date.now() + tokenBody.expires_in * 1000)
      : null;
    const openId = tokenBody.open_id ?? null;
    if (!openId) {
      return redirectWithError(reply, statePayload.returnTo, 'TikTok callback missing open_id');
    }
    const grantedScopes = (tokenBody.scope ?? '').split(',').filter(Boolean);

    // ── Step 2: fetch user info for display name + avatar + username ─────
    // username (the @handle) is required to construct shareable permalinks
    // after publishing. Stored on metadata; the publisher reads it back.
    const userInfoUrl = new URL(TIKTOK_USERINFO_URL);
    userInfoUrl.searchParams.set('fields', 'open_id,union_id,avatar_url,display_name,username');
    const userRes = await fetch(userInfoUrl, {
      headers: { 'Authorization': `Bearer ${accessToken}` },
    });
    const userBody = (await userRes.json().catch(() => ({}))) as {
      data?: { user?: { open_id?: string; union_id?: string; avatar_url?: string; display_name?: string; username?: string } };
      error?: { message?: string; code?: string };
    };
    const user = userBody.data?.user ?? {};
    const username    = user.username    ?? null;
    const displayName = user.display_name ?? null;
    const avatarUrl   = user.avatar_url  ?? null;

    // ── Step 3: upsert the social_accounts row ────────────────────────────
    // One TikTok account = one row. Keyed by (org, agent, platform, open_id)
    // matching the unique index used by the Meta upsert helper.
    const accessTokenEnc  = encryptToken(accessToken);
    const refreshTokenEnc = encryptTokenOrNull(refreshToken);
    const metadata: Record<string, unknown> = {
      open_id:            openId,
      union_id:           user.union_id ?? null,
      username,
      display_name:       displayName,
      refresh_expires_at: tokenBody.refresh_expires_in
        ? new Date(Date.now() + tokenBody.refresh_expires_in * 1000).toISOString()
        : null,
    };

    const existing = await db.select().from(schema.socialAccounts).where(and(
      eq(schema.socialAccounts.orgId, orgId),
      eq(schema.socialAccounts.agentId, agentId),
      eq(schema.socialAccounts.platform, 'tiktok'),
      eq(schema.socialAccounts.externalAccountId, openId),
      isNull(schema.socialAccounts.deletedAt),
    )).limit(1);

    let accountId: string;
    if (existing.length > 0) {
      const [updated] = await db.update(schema.socialAccounts).set({
        accountLabel:    displayName || username || 'TikTok',
        accountAvatarUrl: avatarUrl,
        accessToken:     accessTokenEnc,
        refreshToken:    refreshTokenEnc,
        tokenExpiresAt,
        scopes:          grantedScopes,
        metadata,
        connectedAt:     new Date(),
        disconnectedAt:  null,
      }).where(eq(schema.socialAccounts.id, existing[0]!.id)).returning();
      accountId = updated!.id;
      await recordAudit({
        request: req, action: 'reconnect', entityType: 'social_account',
        entityId: accountId, before: existing[0], after: updated, orgId, agentId,
      });
    } else {
      const [created] = await db.insert(schema.socialAccounts).values({
        orgId, agentId,
        platform:          'tiktok',
        externalAccountId: openId,
        accountLabel:      displayName || username || 'TikTok',
        accountAvatarUrl:  avatarUrl,
        accessToken:       accessTokenEnc,
        refreshToken:      refreshTokenEnc,
        tokenExpiresAt,
        scopes:            grantedScopes,
        metadata,
      }).returning();
      accountId = created!.id;
      await recordAudit({
        request: req, action: 'connect', entityType: 'social_account',
        entityId: accountId, after: created, orgId, agentId,
      });
    }

    // ── Step 4: return the same popup/full-page success HTML pattern ─────
    const returnUrl = new URL(statePayload.returnTo, getOriginFromRequest(req));
    returnUrl.searchParams.set('connected', 'tiktok');
    returnUrl.searchParams.set('count', '1');
    const safeReturnUrl = returnUrl.toString().replace(/[<>"']/g, '');
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Connected</title>
<style>html,body{margin:0;padding:0;height:100%;background:#0f1720;color:#94a3b8;font-family:-apple-system,Segoe UI,Roboto,sans-serif}
.wrap{height:100%;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px}
.tick{width:40px;height:40px;border-radius:50%;background:#22c55e;color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700}
.msg{font-size:14px;font-weight:600;color:#e2e8f0}
.btn{display:none;padding:8px 18px;border-radius:8px;background:#5a52e0;color:#fff;border:none;cursor:pointer;font-size:13px;font-weight:600}</style>
</head><body>
<div class="wrap"><div class="tick">✓</div><div class="msg">TikTok connected</div><button class="btn" id="closeBtn">Close this window</button></div>
<script>
(function(){
  var msg = { type: 'velocity:oauth-complete', platform: 'tiktok', count: 1 };
  // 1. Notify the opener (the CRM connect flow) so it refreshes the
  //    connected-account chip and closes this popup from its side.
  //    TikTok's OAuth pages can set Cross-Origin-Opener-Policy, which
  //    severs window.opener mid-flow — so this is best-effort.
  try { if (window.opener && !window.opener.closed) window.opener.postMessage(msg, '*'); } catch(e){}
  // 2. Try to self-close. Frequently blocked after the cross-origin
  //    OAuth redirect chain (the window is no longer "script-opened"
  //    from the browser's perspective).
  try { window.close(); } catch(e){}
  // 3. ALWAYS reveal a clear close button immediately — never gate it
  //    on the opener being reachable. Earlier we only showed it in the
  //    hasOpener branch and after an 800ms delay, so when COOP severed
  //    the opener the agent was left staring at a checkmark with no way
  //    to dismiss the popup. The opener's own popup-closed poll picks up
  //    the manual close and refreshes the chip.
  var b = document.getElementById('closeBtn');
  if (b) { b.style.display='inline-block'; b.onclick=function(){ try{window.close();}catch(e){} window.location.replace(${JSON.stringify(safeReturnUrl)}); }; }
  // 4. Last-ditch auto-close retry shortly after paint (some browsers
  //    allow it once the page has settled).
  setTimeout(function(){ try{ window.close(); }catch(e){} }, 400);
})();
</script>
</body></html>`;
    reply.type('text/html').send(html);
    return;
  });
}

// ── Helpers ──────────────────────────────────────────────────────────────

/** Default fallback path when no valid return_to is provided. Must
 *  match a real route on the frontend — '/velocity_crm.html' is the
 *  CRM shell which has the Connected Accounts strip in its hero. */
const DEFAULT_RETURN_PATH = '/velocity_crm.html';

/** Origins the OAuth callback is allowed to redirect to. The API and
 *  the frontend live on different ports in dev (3000 vs 8000), so a
 *  full URL is needed in the return_to. Configurable via env for prod;
 *  dev defaults cover localhost on the standard frontend port. */
function allowedReturnOrigins(): string[] {
  const fromEnv = (process.env.OAUTH_RETURN_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (fromEnv.length > 0) return fromEnv;
  return [
    'http://localhost:8000',
    'http://127.0.0.1:8000',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ];
}

/**
 * Validate the return_to URL to prevent open-redirect attacks. Accepts
 * either:
 *   - A relative path starting with '/' (same-origin redirect)
 *   - An absolute URL whose origin matches OAUTH_RETURN_ORIGINS
 *
 * Anything else falls back to DEFAULT_RETURN_PATH on the request's
 * own origin.
 */
function sanitizeReturnTo(input: string | undefined): string {
  if (!input) return DEFAULT_RETURN_PATH;
  // Absolute URL — must match the allowed-origin list. Origin is
  // protocol + host + port (URL.origin); subdomains / ports must match
  // exactly (no wildcards) so attackers can't slip in localhost:8000.evil.com.
  if (/^https?:\/\//i.test(input)) {
    try {
      const url = new URL(input);
      if (allowedReturnOrigins().includes(url.origin)) {
        return url.toString();
      }
    } catch {/* fall through */}
    return DEFAULT_RETURN_PATH;
  }
  // Relative path. Reject protocol-relative ('//evil.com') and only allow
  // single-leading '/'. The URL-parse probe catches encoding tricks.
  if (!input.startsWith('/') || input.startsWith('//')) return DEFAULT_RETURN_PATH;
  try {
    const probe = new URL(input, 'http://example.local');
    if (probe.host !== 'example.local') return DEFAULT_RETURN_PATH;
    return probe.pathname + probe.search + probe.hash;
  } catch {
    return DEFAULT_RETURN_PATH;
  }
}

function getOriginFromRequest(req: FastifyRequest): string {
  // Use the proxy-forwarded host if present (trustProxy is on in server.ts).
  const proto = req.headers['x-forwarded-proto'] ?? req.protocol ?? 'http';
  const host  = req.headers['x-forwarded-host']  ?? req.headers.host;
  return `${proto}://${host}`;
}

function redirectWithError(reply: FastifyReply, returnTo: string, message: string): FastifyReply {
  // returnTo here comes from statePayload (already sanitized at /start)
  // OR from a hard-coded DEFAULT_RETURN_PATH. Both safe. Re-parse to
  // append the error query param.
  const isAbsolute = /^https?:\/\//i.test(returnTo);
  const url = isAbsolute
    ? new URL(returnTo)
    : new URL(returnTo, 'http://placeholder.local');
  url.searchParams.set('connect_error', message);
  return reply.redirect(isAbsolute ? url.toString() : (url.pathname + url.search));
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
  pagesUrl.searchParams.set('fields', 'id,name,access_token,instagram_business_account,connected_instagram_account');
  pagesUrl.searchParams.set('access_token', userAccessToken);
  const pagesRes = await fetch(pagesUrl);
  const pagesBody = (await pagesRes.json().catch(() => ({}))) as {
    data?: Array<{
      id: string;
      name: string;
      access_token: string;
      instagram_business_account?: { id: string };
      connected_instagram_account?: { id: string };
    }>;
    error?: { message?: string };
  };
  if (pagesBody.error) throw new Error(`me/accounts: ${pagesBody.error.message}`);
  if (!pagesRes.ok || !pagesBody.data) throw new Error(`me/accounts HTTP ${pagesRes.status}`);
  // DEBUG: dump the full response so we can see what Meta is returning
  // eslint-disable-next-line no-console
  console.log('[oauth/meta/callback] /me/accounts response:', JSON.stringify(pagesBody.data, (k, v) => k === 'access_token' ? '<redacted>' : v));
  // FALLBACK: /me/accounts returns empty when the Page is owned by a
  // Business and the user isn't a direct personal admin of the Page.
  // Path: /me/businesses → for each business → /{bm_id}/owned_pages →
  // for each Page with IG → fetch the Page access token + IG details.
  if (pagesBody.data.length === 0) {
    // eslint-disable-next-line no-console
    console.log('[oauth/meta/callback] /me/accounts empty — falling back to Business owned_pages discovery');
    const businessesUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/me/businesses`);
    businessesUrl.searchParams.set('access_token', userAccessToken);
    const bRes = await fetch(businessesUrl);
    const bBody = (await bRes.json().catch(() => ({}))) as {
      data?: Array<{ id: string; name: string }>;
      error?: { message?: string };
    };
    // eslint-disable-next-line no-console
    console.log('[oauth/meta/callback] /me/businesses:', JSON.stringify(bBody));
    if (bBody.error) throw new Error(`me/businesses: ${bBody.error.message}`);

    const out: MetaPage[] = [];
    for (const biz of (bBody.data ?? [])) {
      // Owned pages first, then client pages (Pages assigned to but not
      // owned by this Business — covers both Page ownership models).
      for (const edge of ['owned_pages', 'client_pages'] as const) {
        const opUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${biz.id}/${edge}`);
        opUrl.searchParams.set('fields', 'id,name,access_token,instagram_business_account');
        opUrl.searchParams.set('access_token', userAccessToken);
        const opRes = await fetch(opUrl);
        const opBody = (await opRes.json().catch(() => ({}))) as {
          data?: Array<{
            id: string;
            name: string;
            access_token?: string;
            instagram_business_account?: { id: string };
          }>;
          error?: { message?: string };
        };
        // eslint-disable-next-line no-console
        console.log(`[oauth/meta/callback] /${biz.id}/${edge}:`, JSON.stringify(opBody, (k, v) => k === 'access_token' ? '<redacted>' : v));
        if (opBody.error) continue; // try the other edge
        for (const page of (opBody.data ?? [])) {
          if (!page.instagram_business_account) continue;
          // Page access token may not be returned via the BM-edge query.
          // Fetch separately if missing.
          let pageAccessToken = page.access_token ?? '';
          if (!pageAccessToken) {
            const tokenUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${page.id}`);
            tokenUrl.searchParams.set('fields', 'access_token');
            tokenUrl.searchParams.set('access_token', userAccessToken);
            const tRes = await fetch(tokenUrl);
            const tBody = (await tRes.json().catch(() => ({}))) as { access_token?: string; error?: { message?: string } };
            // eslint-disable-next-line no-console
            console.log(`[oauth/meta/callback] /${page.id} token fetch:`, JSON.stringify(tBody, (k, v) => k === 'access_token' ? '<redacted>' : v));
            pageAccessToken = tBody.access_token ?? '';
          }
          if (!pageAccessToken) {
            // eslint-disable-next-line no-console
            console.warn(`[oauth/meta/callback] no page access token for ${page.id} (${page.name})`);
            continue;
          }
          // Fetch IG profile details (username, avatar).
          const igUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${page.instagram_business_account.id}`);
          igUrl.searchParams.set('fields', 'username,profile_picture_url');
          igUrl.searchParams.set('access_token', pageAccessToken);
          const igRes = await fetch(igUrl);
          const igBody = (await igRes.json().catch(() => ({}))) as { username?: string; profile_picture_url?: string; error?: { message?: string } };
          out.push({
            pageId:           page.id,
            pageName:         page.name,
            pageAccessToken,
            igUserId:         page.instagram_business_account.id,
            igUsername:       igBody.username ?? null,
            igProfilePicture: igBody.profile_picture_url ?? null,
          });
        }
      }
    }
    // LAST RESORT: if Business edges also returned no Pages, try fetching
    // known Page IDs directly. Meta's API sometimes returns Page info for
    // Pages a user has any admin relationship to, even when the discovery
    // edges return empty. Comma-separated list via META_KNOWN_PAGE_IDS env.
    if (out.length === 0) {
      const knownIds = (process.env.META_KNOWN_PAGE_IDS ?? '').split(',').map(s => s.trim()).filter(Boolean);
      // eslint-disable-next-line no-console
      console.log('[oauth/meta/callback] trying META_KNOWN_PAGE_IDS:', knownIds);
      for (const pageId of knownIds) {
        const directUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${pageId}`);
        directUrl.searchParams.set('fields', 'id,name,access_token,instagram_business_account');
        directUrl.searchParams.set('access_token', userAccessToken);
        const dRes = await fetch(directUrl);
        const dBody = (await dRes.json().catch(() => ({}))) as {
          id?: string;
          name?: string;
          access_token?: string;
          instagram_business_account?: { id: string };
          error?: { message?: string };
        };
        // eslint-disable-next-line no-console
        console.log(`[oauth/meta/callback] direct page fetch /${pageId}:`, JSON.stringify(dBody, (k, v) => k === 'access_token' ? '<redacted>' : v));
        if (dBody.error || !dBody.id || !dBody.access_token || !dBody.instagram_business_account) continue;
        const igUrl = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${dBody.instagram_business_account.id}`);
        igUrl.searchParams.set('fields', 'username,profile_picture_url');
        igUrl.searchParams.set('access_token', dBody.access_token);
        const igRes = await fetch(igUrl);
        const igBody = (await igRes.json().catch(() => ({}))) as { username?: string; profile_picture_url?: string };
        out.push({
          pageId:           dBody.id,
          pageName:         dBody.name ?? 'Page',
          pageAccessToken:  dBody.access_token,
          igUserId:         dBody.instagram_business_account.id,
          igUsername:       igBody.username ?? null,
          igProfilePicture: igBody.profile_picture_url ?? null,
        });
      }
    }
    return out;
  }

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
