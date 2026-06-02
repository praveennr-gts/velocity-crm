-- 0022_contact_notes_id_to_text.sql
-- Change contact_notes.contact_id from UUID to TEXT so the .NET API
-- can accept Fastify numeric contact IDs (e.g. "79391") for note operations.

BEGIN;

ALTER TABLE contact_notes DROP CONSTRAINT IF EXISTS contact_notes_contact_id_fkey;
ALTER TABLE contact_notes DROP CONSTRAINT IF EXISTS fk_contact_notes_contact;
ALTER TABLE contact_notes ALTER COLUMN contact_id TYPE TEXT USING contact_id::text;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0022_contact_notes_id_to_text', now(),
        'contact_notes.contact_id UUID→TEXT; drop FK constraint')
ON CONFLICT (version) DO NOTHING;

COMMIT;
