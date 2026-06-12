-- 0031_contact_notes_subject.sql
-- Adds optional subject column to contact_notes.
-- Requested by Alex in PR #27 (docs/PR/27.md) — frontend already sends
-- { body, subject } and degrades gracefully until this lands.

BEGIN;

ALTER TABLE public.contact_notes
    ADD COLUMN IF NOT EXISTS subject text;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
    '0031_contact_notes_subject',
    now(),
    'contact_notes: add nullable subject column (PR #27 backend handoff)'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
