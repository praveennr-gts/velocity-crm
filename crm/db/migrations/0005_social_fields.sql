-- ============================================================================
-- Velocity CRM — 0005_social_fields
--
-- Adds `social` + `social_type` columns to both `contacts` and `people`.
--
-- The frontend recently switched its social-link UI from a single `website`
-- string to a (`social`, `socialType`) pair, where `socialType` is the
-- discriminator (website | linkedin | instagram | facebook) that drives the
-- URL shape and the icon. The DB schema didn't follow — `website` existed on
-- `people` only, and `contacts` had no equivalent column at all. As a result
-- every PATCH/POST that included social fields had them silently stripped at
-- the Zod boundary, and after refresh the field came back blank.
--
-- This migration is purely additive:
--   • New columns are nullable text with no default — existing rows are
--     unaffected.
--   • Legacy `people.website` stays in place so historical seed data isn't
--     lost. The frontend reads `social || website` for sub-people as a
--     compatibility shim until website is fully retired.
--
-- After this migration deploys, three things must also ship together:
--   1. Drizzle schema (api/src/db/schema.ts) — gain the new columns.
--   2. Zod request bodies (api/src/routes/contacts.ts + people.ts) — accept
--      the new fields so they don't get stripped.
--   3. Frontend api-client mappers — already pass the fields through; no
--      change needed here.
-- ============================================================================

BEGIN;

ALTER TABLE contacts
  ADD COLUMN social      TEXT,
  ADD COLUMN social_type TEXT;

ALTER TABLE people
  ADD COLUMN social      TEXT,
  ADD COLUMN social_type TEXT;

COMMENT ON COLUMN contacts.social      IS 'Social link / URL value (website, linkedin handle, etc.). Discriminator stored in social_type.';
COMMENT ON COLUMN contacts.social_type IS 'Type label for `social`: website | linkedin | instagram | facebook. Drives URL shape + icon in the UI.';
COMMENT ON COLUMN people.social        IS 'Same as contacts.social — sub-person social link.';
COMMENT ON COLUMN people.social_type   IS 'Same as contacts.social_type — sub-person social link type.';

INSERT INTO schema_migrations (version, description) VALUES
  ('0005_social_fields', 'Add social + social_type columns to contacts and people for the (value, type) social-link UI.');

COMMIT;
