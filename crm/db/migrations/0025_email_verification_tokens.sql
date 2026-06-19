-- One-time tokens for the BWS email verification flow.
--
-- Created on registration and on explicit re-send requests. Consumed (used_at stamped)
-- when the user clicks the verification link. On consumption the application sets
-- auth.credentials.email_verified = true and public.app_user.email_verified_at = now().
--
-- Only registered (BWS) users go through this flow. Direct-client users are
-- pre-verified through the onboarding process and never have tokens created.
--
-- token:      securely generated random string produced by the application
--             (recommended: 32-byte cryptographically random hex).
--             Stored in plain text — the token itself is the secret.
-- expires_at: short-lived (recommended: 24h from creation). Expired tokens
--             are rejected by the application even if used_at is NULL.
-- used_at:    NULL = not yet consumed. NOT NULL = already used; cannot reuse.
--             A token cannot be used twice (application enforces this on write;
--             used_at NOT NULL acts as a database-level guard).

CREATE TABLE IF NOT EXISTS auth.email_verification_tokens (
  id         UUID        NOT NULL DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL,
  token      TEXT        NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT email_verification_tokens_pkey
    PRIMARY KEY (id),

  CONSTRAINT fk_email_verification_tokens_user
    FOREIGN KEY (user_id)
    REFERENCES public.app_user(id)
    ON DELETE CASCADE,

  CONSTRAINT uq_email_verification_tokens_token
    UNIQUE (token)
);

-- Lookup by user_id (e.g., list a user's pending tokens for re-send throttle).
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id
  ON auth.email_verification_tokens (user_id);

-- Fast token lookup on the verification link click — only non-consumed tokens
-- are relevant; consumed tokens are excluded to keep the index lean.
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_active
  ON auth.email_verification_tokens (token)
  WHERE used_at IS NULL;
