-- Migration 0004: Add crm_contact_id to portfolio.users
-- Velocity-specific bridge field — links an Affinity visitor to a Velocity CRM contact.
-- Not in the real Affinity MS SQL schema; set by the Portfolio API bridge
-- when a visitor's email matches an existing contact, or when a new lead is created.

BEGIN;

ALTER TABLE portfolio.users
    ADD COLUMN IF NOT EXISTS crm_contact_id TEXT;

CREATE INDEX IF NOT EXISTS users_crm_contact_id_idx
    ON portfolio.users (crm_contact_id)
    WHERE crm_contact_id IS NOT NULL;

INSERT INTO schema_migrations (version) VALUES ('0004') ON CONFLICT DO NOTHING;

COMMIT;
