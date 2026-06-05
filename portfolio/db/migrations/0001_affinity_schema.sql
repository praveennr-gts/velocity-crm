-- Migration 0001: Create portfolio schema and users table
-- Database: affinity
-- Mirrors: RE_RENO_Personalization.[dbo].[User_Registration] on cmsdbs.gabriels.net

BEGIN;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version     TEXT PRIMARY KEY,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE SCHEMA IF NOT EXISTS portfolio;

CREATE TABLE IF NOT EXISTS portfolio.users (
    id_user                  SERIAL PRIMARY KEY,
    id_client                INT NOT NULL,
    id_website               INT NOT NULL,
    provider                 TEXT NOT NULL DEFAULT 'Website',
    date_created             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login               TIMESTAMPTZ,
    enabled                  BOOLEAN NOT NULL DEFAULT TRUE,
    email_alert              SMALLINT NOT NULL DEFAULT 0,
    alert_format             SMALLINT NOT NULL DEFAULT 1,
    custom_properties        TEXT,
    agent_association_id     TEXT,
    agent_association_email  TEXT,
    broker_association_id    TEXT,
    broker_association_email TEXT,
    -- PII stored encrypted (encryption/decryption at application layer)
    -- email_hash used for lookup without decryption
    email_hash               BYTEA,
    password_hash            BYTEA,
    username_encrypted       BYTEA,
    password_encrypted       BYTEA,
    email_encrypted          BYTEA,
    phone_encrypted          BYTEA,
    country_encrypted        BYTEA,
    state_encrypted          BYTEA,
    city_encrypted           BYTEA,
    address_encrypted        BYTEA,
    zip_code_encrypted       BYTEA,
    email_validation_at      TIMESTAMPTZ,
    email_validation_guid    UUID,
    reset_password_guid      UUID
);

CREATE INDEX IF NOT EXISTS users_client_website_idx
    ON portfolio.users (id_client, id_website);

CREATE INDEX IF NOT EXISTS users_email_hash_idx
    ON portfolio.users (email_hash)
    WHERE email_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS users_agent_assoc_idx
    ON portfolio.users (agent_association_id)
    WHERE agent_association_id IS NOT NULL;

INSERT INTO schema_migrations (version) VALUES ('0001') ON CONFLICT DO NOTHING;

COMMIT;
