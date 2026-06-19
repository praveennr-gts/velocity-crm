# Design — Server-Side Google OAuth (durable provider reconnect)

> Goal: provider connection survives logout/login and long gaps **without
> re-consent**, instead of dying with the ~1-hour access token. Replaces the
> browser GIS *token* flow (no refresh token) with the **authorization-code
> flow + offline refresh token stored server-side**.
>
> Owner split: frontend + Fastify backend = buildable now (Mike's Claude).
> Google **Web** client + secret = Mike (production-verification track).
> Migration + env + deploy = Jeya. Ties into `GOOGLE_PRODUCTION_CHECKLIST.md`.

---

## Why the current flow can't do it
`google.accounts.oauth2.initTokenClient` (GIS token model) returns access
tokens directly, **no refresh token**, ~1 hr life. `requestAccessToken({prompt:""})`
can't reliably mint a new token without a user gesture, and on-load token
requests are blocked → after ~1 hr (or a session change) reconnect requires a
click. There is no purely-frontend fix; a refresh token must be held
server-side (and must never reach the browser).

---

## Target flow (authorization-code + offline)
1. **Connect (frontend):** `google.accounts.oauth2.initCodeClient({ client_id,
   scope, ux_mode:'popup', access_type:'offline', prompt:'consent', callback })`
   → returns an **auth code**.
2. **Exchange (frontend → backend):** `POST /oauth/google/exchange { code }`.
   Backend calls Google's token endpoint with `client_id` + **client_secret** +
   `grant_type=authorization_code` → `{ access_token, refresh_token, expires_in,
   scope }`. Store the **refresh_token encrypted**, plus the current access
   token + expiry, keyed by (org_id, agent_id, provider='google').
3. **Use (frontend → backend):** `GET /oauth/google/token` → returns a valid
   access token. If the cached one is within 60s of expiry, the backend uses
   the stored refresh token to mint a new one (server-to-server, silent),
   updates the row, and returns it. The browser never sees the refresh token.
4. **Disconnect:** `DELETE /oauth/google/token` → revoke at Google + delete the
   row.

---

## Backend (Fastify CRM API — `crm/api`)

**Migration `00NN_google_oauth_tokens.sql`:**
```
CREATE TABLE public.provider_oauth_tokens (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id      UUID NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  provider      TEXT NOT NULL CHECK (provider IN ('google','microsoft365')),
  refresh_token_enc TEXT NOT NULL,         -- AES-GCM encrypted, never returned
  access_token  TEXT,
  access_expires_at TIMESTAMPTZ,
  scope         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (agent_id, provider)
);
```

**Routes** (`crm/api/src/routes/oauth.ts`, scoped by req.scope org/agent):
- `POST /oauth/google/exchange { code, redirectUri }` → exchange, encrypt+store
  refresh token, return `{ connected: true, email }` (NOT the tokens).
- `GET  /oauth/google/token` → `{ accessToken, expiresAt }`, refreshing first if
  near expiry. 401 if no stored token (frontend then prompts connect).
- `DELETE /oauth/google/token` → revoke + delete.

**Crypto:** AES-256-GCM via the **existing** `crm/api/src/lib/oauth-tokens.ts`
(`encryptToken` / `decryptToken`) — the same module + key already used for
`social_accounts` tokens. The key env var is therefore **`OAUTH_TOKEN_KEY`**
(32 bytes, base64), NOT a new `OAUTH_TOKEN_ENC_KEY` — reusing the established
crypto avoids a second key to manage. Refresh tokens are decrypted only
in-process for the Google call, never logged, never sent to the client.

**Env (dev server + prod):**
`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `OAUTH_TOKEN_KEY`
(already required for social OAuth), and optionally `GOOGLE_OAUTH_REDIRECT_URI`
(the popup flow defaults to `postmessage`; only needed for a full-page redirect
variant).

**Auth scoping:** the three endpoints are plain XHR from the authenticated CRM,
so they run through the normal auth middleware and read `req.scope`
(org/agent) — no CSRF state token needed (unlike the Meta/TikTok browser-nav
`/start`+`/callback` flows). The middleware's blanket `/oauth/*` auth-bypass was
narrowed to only `.../start` and `.../callback` so the Google XHR endpoints are
properly scoped.

---

## Frontend (`velocity-nextjs`)
- New `public/oauth/google-serverflow.js` (or extend the provider layer): use
  `initCodeClient` instead of `initTokenClient`; on connect, POST the code to
  `/oauth/google/exchange`.
- The provider layer's "get an access token" path calls `GET /oauth/google/token`
  instead of reading a GIS token from localStorage. gmail.js/google-calendar.js
  keep working — they just source the token from the backend.
- Gate behind a flag (`VELOCITY_CONFIG.google.serverFlow`) so we can ship the
  code and flip it on once the backend + Web client exist; falls back to the
  current GIS flow until then.

---

## External prerequisites (not code)
1. **Google production *Web* OAuth client WITH a client secret** — the code flow
   needs a confidential client (the current `apps.googleusercontent.com` is a
   public client, no secret). Created in Google Cloud Console as part of the
   production client setup (`GOOGLE_PRODUCTION_CHECKLIST.md`, with the
   `suite.gabriels.ai` verified origin + a redirect URI).
2. **Deploy (Jeya):** run migration `0019`, set `GOOGLE_OAUTH_CLIENT_ID` +
   `GOOGLE_OAUTH_CLIENT_SECRET` (and ensure `OAUTH_TOKEN_KEY` is set — it is
   already required for social OAuth), restart the API so the new route is live.
   The route is config-guarded: with the client id/secret unset it returns 503,
   so deploying the code ahead of the env is safe.

---

## Build order
1. Write this spec ✅ (here).
2. **Frontend + Fastify backend** against the spec, flag OFF ✅ (built — see
   "Implementation status" below).
3. Create the production **Web** client + secret (Mike, Google Console).
4. Set env + run migration + flip flag ON (Jeya deploy) → test the durable
   reconnect end-to-end.

Steps 1–2 are done. Steps 3–4 ride the production-verification track.

---

## Implementation status (built — flag OFF, pending production deploy)

All code below is committed on PR #37 (`mike/auth-session-resilience`). It is
**inert** until `VELOCITY_CONFIG.google.serverFlow` is flipped to `true` AND the
backend env is set; the legacy GIS token flow runs unchanged in the meantime.

Steps 3–4 from the build order above (production Web client + Jeya deploy) are
**not yet done** as of 2026-06-18. Flag remains OFF in `public/oauth/config.js`.

**Backend (`crm/api`):**
- `db/migrations/0019_provider_oauth_tokens.sql` — the token table (one row per
  agent+provider; `refresh_token_enc`, `access_token`, `access_expires_at`,
  `scope`, `email`; `set_updated_at` trigger; unique `(agent_id, provider)`).
- `src/db/schema.ts` — `providerOauthTokens` Drizzle table + `ProviderOauthToken`
  types.
- `src/routes/oauth.ts` — added `POST /oauth/google/exchange`,
  `GET /oauth/google/token`, `DELETE /oauth/google/token` (reuses
  `encryptToken`/`decryptToken` + `recordAudit`). `invalid_grant` on refresh
  prunes the dead row and returns 401 so the UI re-prompts Connect.
- `src/middleware/auth.ts` — narrowed the `/oauth/*` auth-bypass to
  `.../start` + `.../callback` only, so the Google XHR endpoints are scoped.
- `src/lib/audit.ts` — added the `provider_oauth_token` audit entity type.

**Frontend (`velocity-nextjs`):**
- `public/oauth/config.js` — added `google.serverFlow: false` flag (documented).
- `public/oauth/google-serverflow.js` — new module: GIS `initCodeClient` popup →
  backend exchange; exposes `window.googleServerFlow`.
- `public/oauth/gmail.js` — flag-gated delegation in `gmailSignIn`, `initGmail`,
  `gmailSilentRefresh`, `gmailRefreshTokenSilent` (401-retry), `gmailSignOut`.
  When the flag is off, none of it runs.
- `lib/crm/client.ts` — `vApi.googleExchange` / `googleGetToken` /
  `googleDisconnect`, using a dedicated fetch that does **not** log the user out
  on 401 (a 401 here = "not connected to Google", not "CRM session invalid").
- `store/provider.tsx` — installs the `window.__velocityGoogleOAuth` bridge so
  the public script can reach the authenticated CRM API.
- `app/layout.tsx` — loads `google-serverflow.js` after `config.js`.

Typecheck: backend + frontend both clean (no new errors). End-to-end durable
reconnect can only be tested after step 3 (Web client) + step 4 (deploy).
