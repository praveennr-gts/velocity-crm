-- 0019_contact_model_alignment.sql
-- Aligns the shared database so both Mike's new-design frontend (Node/Drizzle)
-- and the .NET CRM backend can coexist on the same schema without conflicts.
--
-- Background:
--   Migrations 0001–0013 (Node CRM) created the base schema: contacts with
--   all new-design fields (display_as, score, title, sync_id, search_tsv, etc.),
--   people, activities, audit_events, dismissed_provider_contacts.
--   Migrations 0015–0018 (.NET CRM) added legacy-parity tables: contact_emails,
--   contact_phones, contact_addresses, contact_notes, contact_status_definitions,
--   contact_type_definitions, tag_definitions, contact_tags, contact_shared_agents,
--   contact_family_members, lead_* tables, preferences tables.
--
-- This migration resolves three conflicts and improves one shared capability:
--
--   1. DROP contacts.status CHECK constraint
--      The 0001 schema locked status to 7 hardcoded values. Our 0015 migration
--      seeded contact_status_definitions with a wider set (engaged, listing,
--      pending-listing, etc.). The CHECK must go so both the legacy status keys
--      AND any org-defined custom statuses can be stored.
--
--   2. Make lead_activities.lead_id nullable
--      0016 created lead_activities with lead_id NOT NULL. The legacy system
--      (and Mike's activities table) supports contact-level activities that are
--      not tied to any lead (calls, notes, appointments logged directly on a
--      contact). Making lead_id optional unifies the two activity patterns
--      without a second activities table.
--
--   3. Widen contacts.search_tsv
--      The 0001 GENERATED column only covers name/email/company/notes/city/state.
--      Migration 0015 added first_name/last_name; 0005 added social. Titles,
--      names, and phone numbers are the top search terms in both UIs. We drop
--      and recreate the GENERATED column with the full field set.
--
--   4. Reconcile contact_family_members vs people
--      The `people` table (0001) stores household co-records inside a single
--      contact (e.g. a couple sharing one record). `contact_family_members`
--      (0018) stores related-but-separate contacts (legacy ContactFamilyMembers).
--      They serve different purposes and should coexist. We add a `sync_id`
--      column to `people` so household sub-records can carry their own
--      Google/Outlook linkage (currently `people` only has `resource_name`).

BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. DROP contacts.status CHECK constraint
-- ─────────────────────────────────────────────────────────────────────────────
-- The check is named ck_contacts_status in migration 0001. Drop it so the
-- column accepts any text value. Valid values are now governed by
-- contact_status_definitions (seeded in 0015) rather than a DB constraint.
-- The application layer enforces valid status keys at the API boundary.

ALTER TABLE contacts DROP CONSTRAINT IF EXISTS ck_contacts_status;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Make lead_activities.lead_id nullable
-- ─────────────────────────────────────────────────────────────────────────────
-- Allows an activity row to be scoped to a contact without a corresponding
-- lead. Both patterns are now valid:
--   • lead_id SET, contact_id NULL  → lead system activity (routing, assignment, etc.)
--   • lead_id SET, contact_id SET  → lead activity tied to matched contact
--   • lead_id NULL, contact_id SET → standalone contact activity (call, note, appt)
-- A CHECK constraint enforces that at least one of lead_id or contact_id is set.

ALTER TABLE lead_activities
  ALTER COLUMN lead_id DROP NOT NULL;

ALTER TABLE lead_activities
  DROP CONSTRAINT IF EXISTS ck_lead_activity_has_parent;

ALTER TABLE lead_activities
  ADD CONSTRAINT ck_lead_activity_has_parent
    CHECK (lead_id IS NOT NULL OR contact_id IS NOT NULL);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Widen contacts.search_tsv
-- ─────────────────────────────────────────────────────────────────────────────
-- PostgreSQL GENERATED columns cannot be altered in-place — drop and recreate.
-- The new expression adds first_name, last_name, title, phone1, phone2 to the
-- existing set. This triggers a full-table rewrite (one-time cost on deploy).
-- The GIN index is recreated automatically because it references the column.

ALTER TABLE contacts DROP COLUMN IF EXISTS search_tsv;

ALTER TABLE contacts
  ADD COLUMN search_tsv tsvector GENERATED ALWAYS AS (
    to_tsvector('english',
      coalesce(name,       '') || ' ' ||
      coalesce(first_name, '') || ' ' ||
      coalesce(last_name,  '') || ' ' ||
      coalesce(email,      '') || ' ' ||
      coalesce(phone1,     '') || ' ' ||
      coalesce(phone2,     '') || ' ' ||
      coalesce(company,    '') || ' ' ||
      coalesce(title,      '') || ' ' ||
      coalesce(city,       '') || ' ' ||
      coalesce(state,      '') || ' ' ||
      coalesce(notes,      '')
    )
  ) STORED;

-- Recreate GIN index on the new column definition.
DROP INDEX IF EXISTS contacts_search_tsv_idx;
CREATE INDEX contacts_search_tsv_idx ON contacts USING GIN (search_tsv);

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Add sync_id to people table
-- ─────────────────────────────────────────────────────────────────────────────
-- `people` already has `resource_name` (Google People API resource name).
-- Adding `sync_id` mirrors the contacts table pattern so household sub-people
-- can carry their own provider contact ID for two-way sync.

ALTER TABLE people
  ADD COLUMN IF NOT EXISTS sync_id TEXT;

CREATE INDEX IF NOT EXISTS people_sync_id_idx
  ON people (sync_id) WHERE sync_id IS NOT NULL;

COMMENT ON COLUMN people.sync_id IS
  'Provider contact ID (e.g. Gmail people/c12345). Mirrors contacts.sync_id for sub-person sync linkage.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Add supporting indexes for the unified activity queries
-- ─────────────────────────────────────────────────────────────────────────────
-- Now that lead_id is nullable, contact-only activity queries need their own
-- index path. The existing idx_lead_activities_contact already covers
-- (contact_id, created_at DESC) but only for non-null contact_id rows.
-- Add a complementary index for the standalone-contact-activity pattern.

CREATE INDEX IF NOT EXISTS idx_lead_activities_contact_standalone
  ON lead_activities (contact_id, created_at DESC)
  WHERE lead_id IS NULL AND contact_id IS NOT NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- Migration record
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0019_contact_model_alignment',
  now(),
  'Drop contacts.status CHECK (contact_status_definitions governs valid values); make lead_activities.lead_id nullable + add parent CHECK; widen search_tsv to include first_name/last_name/title/phone1/phone2; add people.sync_id'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
