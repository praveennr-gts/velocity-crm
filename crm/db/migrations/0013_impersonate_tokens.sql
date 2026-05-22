-- 0013_impersonate_tokens.sql
-- One-time impersonation tokens for admin login-as flow.
-- Pattern mirrors auth.password_reset_tokens.
--
-- Flow:
--   Admin:  POST /api/auth/impersonate           → stores token, returns raw token + expiry
--   Anyone: POST /api/auth/impersonate/redeem     → consumes token, returns full TokenPair
--           (access JWT carries impersonated_by claim for audit)

CREATE TABLE auth.impersonate_tokens (
  id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  target_agent_id  UUID         NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  created_by       UUID         NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  token_hash       TEXT         NOT NULL UNIQUE,   -- SHA-256 hex of raw opaque token
  expires_at       TIMESTAMPTZ  NOT NULL,
  used_at          TIMESTAMPTZ,                    -- set on first (and only) redemption
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_impersonate_tokens_target
  ON auth.impersonate_tokens (target_agent_id)
  WHERE used_at IS NULL;

CREATE INDEX idx_impersonate_tokens_hash
  ON auth.impersonate_tokens (token_hash)
  WHERE used_at IS NULL;

COMMENT ON TABLE  auth.impersonate_tokens              IS 'One-time tokens allowing admins to log in as another user.';
COMMENT ON COLUMN auth.impersonate_tokens.token_hash   IS 'SHA-256 hex of raw opaque token. Raw token is returned to caller only once.';
COMMENT ON COLUMN auth.impersonate_tokens.created_by   IS 'Admin agent who requested impersonation. Echoed in impersonated_by JWT claim.';
COMMENT ON COLUMN auth.impersonate_tokens.used_at      IS 'Set on redemption. Token is single-use.';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0013_impersonate_tokens',
  now(),
  'Admin impersonation token table — one-time opaque tokens for login-as flow'
)
ON CONFLICT (version) DO NOTHING;
