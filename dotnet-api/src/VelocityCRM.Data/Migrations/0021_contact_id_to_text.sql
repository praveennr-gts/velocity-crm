-- 0021_contact_id_to_text.sql
-- Change contact_id / person_id columns from UUID to TEXT on tasks, deals,
-- and activities tables so the .NET API can accept the CRM's numeric contact
-- IDs (e.g. "79391") as well as UUIDs without a type-mismatch error.
--
-- FK constraints must be dropped first (verified names from DB):
--   tasks.contact_id      → tasks_contact_id_fkey
--   deals.contact_id      → deals_contact_id_fkey
--   activities.contact_id → fk_activities_contact
--   activities.person_id  → fk_activities_person

BEGIN;

-- ── tasks ─────────────────────────────────────────────────────────────────────
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_contact_id_fkey;
ALTER TABLE tasks ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;

-- ── deals ─────────────────────────────────────────────────────────────────────
ALTER TABLE deals DROP CONSTRAINT IF EXISTS deals_contact_id_fkey;
ALTER TABLE deals ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;

-- ── activities ────────────────────────────────────────────────────────────────
ALTER TABLE activities DROP CONSTRAINT IF EXISTS fk_activities_contact;
ALTER TABLE activities DROP CONSTRAINT IF EXISTS fk_activities_person;
ALTER TABLE activities ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;
ALTER TABLE activities ALTER COLUMN person_id  TYPE TEXT USING person_id::text;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0021_contact_id_to_text', now(),
        'contact_id/person_id UUID→TEXT on tasks, deals, activities; drop FK constraints')
ON CONFLICT (version) DO NOTHING;

COMMIT;
