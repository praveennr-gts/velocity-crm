-- 0021_contact_id_to_text.sql
-- Change contact_id / person_id columns from UUID to TEXT on tasks, deals,
-- and activities tables so the .NET API can accept the CRM's numeric contact
-- IDs (e.g. "79391") as well as UUIDs without a type-mismatch error.
--
-- FK constraints on contact_id must be dropped first; contacts are now
-- referenced by external string ID, not by a local UUID FK.

BEGIN;

-- ── tasks ─────────────────────────────────────────────────────────────────────
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_contact_id_fkey;
ALTER TABLE tasks ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;

-- ── deals ─────────────────────────────────────────────────────────────────────
ALTER TABLE deals DROP CONSTRAINT IF EXISTS deals_contact_id_fkey;
ALTER TABLE deals ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;

-- ── activities (contact_id + person_id) ───────────────────────────────────────
DO $$
BEGIN
  -- drop FK constraints if they exist
  ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_contact_id_fkey;
  ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_person_id_fkey;

  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'activities' AND column_name = 'contact_id') THEN
    ALTER TABLE activities ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'activities' AND column_name = 'person_id') THEN
    ALTER TABLE activities ALTER COLUMN person_id TYPE TEXT USING person_id::text;
  END IF;
END $$;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0021_contact_id_to_text', now(),
        'contact_id/person_id UUID→TEXT on tasks, deals, activities; drop FK constraints')
ON CONFLICT (version) DO NOTHING;

COMMIT;
