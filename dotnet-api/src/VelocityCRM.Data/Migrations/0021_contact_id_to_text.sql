-- 0021_contact_id_to_text.sql
-- Change contact_id / person_id columns from UUID to TEXT on tasks, deals,
-- and activities tables so the .NET API can accept the CRM's numeric contact
-- IDs (e.g. "79391") as well as UUIDs without a type-mismatch error.
--
-- Existing UUID rows are preserved; the cast is lossless (UUID → text).

BEGIN;

ALTER TABLE tasks
  ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;

ALTER TABLE deals
  ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;

-- activities table uses both contact_id and person_id
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'activities' AND column_name = 'contact_id') THEN
    ALTER TABLE activities
      ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'activities' AND column_name = 'person_id') THEN
    ALTER TABLE activities
      ALTER COLUMN person_id TYPE TEXT USING person_id::text;
  END IF;
END $$;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0021_contact_id_to_text', now(),
        'contact_id/person_id UUID→TEXT on tasks, deals, activities')
ON CONFLICT (version) DO NOTHING;

COMMIT;
