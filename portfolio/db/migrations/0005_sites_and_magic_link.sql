-- Migration 0005: Sites registry + magic link auth fields
-- portfolio.sites replaces the old portfolio_sites table (removed in schema rewrite).
-- Magic link fields on portfolio.users enable passwordless chat-lead auth.

BEGIN;

-- ── portfolio.sites ──────────────────────────────────────────────────────────
-- Registry of broker/agent websites that integrate with the Portfolio API.
-- Each site has a fixed api_key the website sends on every request so the
-- Portfolio API can resolve id_client / id_website without accepting raw IDs.
CREATE TABLE IF NOT EXISTS portfolio.sites (
    id               SERIAL PRIMARY KEY,
    id_client        INT NOT NULL,
    id_website       INT NOT NULL,
    api_key          UUID NOT NULL DEFAULT gen_random_uuid(),
    display_name     TEXT NOT NULL,
    agent_legacy_id  TEXT,
    active           BOOLEAN NOT NULL DEFAULT TRUE,
    date_created     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (id_client, id_website)
);

CREATE UNIQUE INDEX IF NOT EXISTS sites_api_key_idx ON portfolio.sites (api_key);

-- Dev site — id_client=529, id_website=529 matches our ES listing prefix.
-- Fixed api_key so dev tooling doesn't need a DB lookup to know it.
INSERT INTO portfolio.sites (id_client, id_website, api_key, display_name, agent_legacy_id)
VALUES (529, 529, '00000000-0000-0000-0000-000000000529', 'Gabriels Digital Marketing Suite', '82278')
ON CONFLICT (id_client, id_website) DO NOTHING;

-- ── Magic link fields on portfolio.users ─────────────────────────────────────
-- Enables passwordless auth for chat leads (visitor types email → gets a
-- one-time link). Token is crypto.randomBytes(32) hex, 15-minute expiry,
-- single-use (cleared on consumption). attempts used for future rate-limiting.
ALTER TABLE portfolio.users
    ADD COLUMN IF NOT EXISTS magic_link_token      TEXT,
    ADD COLUMN IF NOT EXISTS magic_link_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS magic_link_attempts   INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS users_magic_link_idx
    ON portfolio.users (magic_link_token)
    WHERE magic_link_token IS NOT NULL;

INSERT INTO schema_migrations (version) VALUES ('0005') ON CONFLICT DO NOTHING;

COMMIT;
