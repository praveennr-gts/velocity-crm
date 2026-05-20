-- 0012_auth_credentials.sql
-- Auth schema: separate credential store keeps passwords isolated from business data.
-- Agents log in via auth.credentials (email + bcrypt hash).
-- JWTs are short-lived (15m); refresh tokens are long-lived and stored hashed.

CREATE SCHEMA IF NOT EXISTS auth;

-- ─── 1. Credentials ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS auth.credentials (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id        uuid        NOT NULL UNIQUE REFERENCES public.agents(id) ON DELETE CASCADE,
  email           text        NOT NULL,
  password_hash   text        NOT NULL,  -- bcrypt $2b$ work factor 12
  email_verified  boolean     NOT NULL DEFAULT false,
  active          boolean     NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Case-insensitive email lookup
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_credentials_email
  ON auth.credentials (lower(email));

CREATE INDEX IF NOT EXISTS idx_auth_credentials_agent_id
  ON auth.credentials (agent_id);

-- ─── 2. Refresh tokens ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS auth.refresh_tokens (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id        uuid        NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  org_id          uuid        NOT NULL REFERENCES public.organizations(id),
  token_hash      text        NOT NULL UNIQUE,  -- SHA-256 hex of raw opaque token
  expires_at      timestamptz NOT NULL,
  revoked_at      timestamptz,
  ip_address      text,
  user_agent      text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_refresh_tokens_agent
  ON auth.refresh_tokens (agent_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_auth_refresh_tokens_hash
  ON auth.refresh_tokens (token_hash)
  WHERE revoked_at IS NULL;

-- ─── 3. Password reset tokens ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS auth.password_reset_tokens (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id        uuid        NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  token_hash      text        NOT NULL UNIQUE,  -- SHA-256 hex of raw token
  expires_at      timestamptz NOT NULL,
  used_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_password_reset_agent
  ON auth.password_reset_tokens (agent_id)
  WHERE used_at IS NULL;

-- ─── 4. Migration record ─────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0012_auth_credentials',
  now(),
  'Auth schema: credentials, refresh_tokens, password_reset_tokens'
)
ON CONFLICT (version) DO NOTHING;
