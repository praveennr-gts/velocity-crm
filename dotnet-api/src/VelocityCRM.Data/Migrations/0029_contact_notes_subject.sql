-- 0029_contact_notes_subject.sql
-- Add a `subject` column to contact_notes.
--
-- The contact-detail Notes tab shows notes as a Date · Subject · Note table
-- (ported from the legacy prototype) and its add/edit modal captures a Subject
-- alongside the note body. contact_notes only stored `content`, so the subject
-- had nowhere to persist. Nullable + additive; existing notes show "—".

BEGIN;

ALTER TABLE public.contact_notes
  ADD COLUMN IF NOT EXISTS subject text;

COMMENT ON COLUMN public.contact_notes.subject IS 'Optional note title shown in the Notes tab table, captured by the note add/edit modal alongside the body (content).';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0029_contact_notes_subject', now(), 'Add subject text column to contact_notes')
ON CONFLICT (version) DO NOTHING;

COMMIT;
