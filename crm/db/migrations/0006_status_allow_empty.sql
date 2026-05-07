-- ============================================================================
-- Velocity CRM — 0006_status_allow_empty
--
-- The CRM frontend uses an empty string ('') as the "None" status sentinel —
-- contacts with no explicit status. The API Zod schema (status: union of enum
-- + literal '')  and the API insert default (`body.status ?? ''`) were both
-- updated to support this. The DB CHECK constraint was not, so any insert
-- without a status (notably bulk imports) blew up with:
--   ERROR: new row for relation "contacts" violates check constraint
--   "ck_contacts_status"
--
-- Drop and recreate the constraint with '' included. Keeps the existing
-- enum values and adds '' to mean "no status set."
-- ============================================================================

BEGIN;

ALTER TABLE contacts DROP CONSTRAINT ck_contacts_status;
ALTER TABLE contacts ADD CONSTRAINT ck_contacts_status
  CHECK (status IN ('', 'New', 'Hot', 'Warm', 'Cold', 'General', 'Closed', 'Inactive'));

INSERT INTO schema_migrations (version, description) VALUES
  ('0006_status_allow_empty', 'Allow empty string in contacts.status to support the "None" sentinel from imports.');

COMMIT;
