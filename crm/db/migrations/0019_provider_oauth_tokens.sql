-- 0019_provider_oauth_tokens.sql
-- Durable server-side OAuth token store for provider auto-reconnect.
--
-- The browser GIS *token* flow (initTokenClient) returns ~1-hour access tokens
-- with NO refresh token, so provider reconnect dies after ~1 hr / logout and
-- needs a fresh user click. The fix is the OAuth *authorization-code* flow with
-- access_type=offline: the backend exchanges the code for a refresh token,
-- stores it encrypted here, and mints fresh access tokens server-to-server.
--
-- One row per (agent, provider). The refresh token is AES-256-GCM encrypted at
-- rest (lib/oauth-tokens.ts, OAUTH_TOKEN_KEY) — same cipher as social_accounts.
-- It is NEVER returned to the browser; the frontend only ever receives a
-- short-lived access token via GET /oauth/google/token.
--
-- Spec: docs/GOOGLE_OAUTH_SERVER_SIDE.md

CREATE TABLE IF NOT EXISTS public.provider_oauth_tokens (
  id                 UUID        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id             UUID        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id           UUID        NOT NULL REFERENCES public.agents(id)        ON DELETE CASCADE,
  provider           TEXT        NOT NULL CHECK (provider IN ('google', 'microsoft365')),
  refresh_token_enc  TEXT        NOT NULL,   -- AES-256-GCM ciphertext (v1:...), never returned to client
  access_token       TEXT,                   -- cached access token, refreshed server-side near expiry
  access_expires_at  TIMESTAMPTZ,            -- when the cached access_token stops being valid
  scope              TEXT,                   -- space-delimited granted scopes (from the token response)
  email              TEXT,                   -- the connected account's email, for display/dedup
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_provider_oauth_tokens_agent_provider UNIQUE (agent_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_provider_oauth_tokens_agent
  ON public.provider_oauth_tokens (agent_id);

CREATE INDEX IF NOT EXISTS idx_provider_oauth_tokens_org
  ON public.provider_oauth_tokens (org_id);

CREATE TRIGGER provider_oauth_tokens_set_updated_at
  BEFORE UPDATE ON public.provider_oauth_tokens
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  public.provider_oauth_tokens                   IS 'Server-side OAuth refresh-token store (authorization-code + offline) for durable provider reconnect. One row per agent per provider.';
COMMENT ON COLUMN public.provider_oauth_tokens.refresh_token_enc IS 'AES-256-GCM encrypted refresh token (lib/oauth-tokens.ts). Decrypted only in-process for the Google token call; never returned to the browser.';
COMMENT ON COLUMN public.provider_oauth_tokens.access_token      IS 'Cached short-lived access token. Backend refreshes it via the stored refresh token when within 60s of expiry.';
COMMENT ON COLUMN public.provider_oauth_tokens.access_expires_at IS 'Expiry of the cached access_token. GET /oauth/google/token refreshes when now() is within 60s of this.';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0019_provider_oauth_tokens',
  now(),
  'Provider OAuth token store — durable server-side reconnect (auth-code + offline refresh token)'
)
ON CONFLICT (version) DO NOTHING;
