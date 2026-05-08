-- 0004_magic_link_tokens.sql
--
-- Magic-link / passwordless auth columns on portfolio_users.
--
-- Why this exists:
--   The website's chat widget needs to be usable by logged-out visitors.
--   When an anonymous visitor types name + email and hits "Chat", we
--   either:
--     • Create a brand new portfolio_user (no password) and drop a
--       session cookie immediately, OR
--     • If the email is already registered, email a magic link with a
--       short-lived token. Click → set session cookie → logged in.
--   In both cases the visitor never types a password.
--
--   These columns hold the dev-mode magic-link token between
--   POST /chat-leads (issued) and GET /users/verify (consumed).
--
-- Security:
--   • magic_link_token is 32 random bytes hex-encoded (64 chars)
--   • single-use: cleared on consumption
--   • expires after 15 min (server-enforced via magic_link_expires_at)
--   • magic_link_attempts is a soft rate-limit counter (max 5 within
--     the active token window before regeneration is blocked)
--
-- The existing email_verify_token + password_reset_token columns are
-- intentionally separate. Each serves a distinct security boundary
-- (email confirmation, password reset, magic-link sign-in). They share
-- one table but never share a token value.

BEGIN;

ALTER TABLE portfolio_users
  ADD COLUMN magic_link_token       text,
  ADD COLUMN magic_link_expires_at  timestamptz,
  ADD COLUMN magic_link_attempts    integer NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX ix_portfolio_users_magic_link_token
  ON portfolio_users (magic_link_token)
  WHERE magic_link_token IS NOT NULL;

COMMENT ON COLUMN portfolio_users.magic_link_token IS
  '64-char hex token issued by /chat-leads (existing-user branch). Cleared on /users/verify consumption. NULL when no link is outstanding.';
COMMENT ON COLUMN portfolio_users.magic_link_expires_at IS
  '15 min after issuance. Server rejects tokens past this even if still in the row.';
COMMENT ON COLUMN portfolio_users.magic_link_attempts IS
  'Soft counter; bump on each /chat-leads request that issues a link. Used for rate limiting future endpoints.';

INSERT INTO schema_migrations (version, description) VALUES
  ('0004_magic_link_tokens',
   'magic_link_token + magic_link_expires_at + magic_link_attempts columns on portfolio_users for passwordless login on chat-lead capture.')
ON CONFLICT (version) DO NOTHING;

COMMIT;
