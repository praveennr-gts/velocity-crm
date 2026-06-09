-- 0028_tasks_message.sql
-- Add a free-text `message` column to tasks.
--
-- The contact-detail Tasks tab (and the shared Actions → Task modal) capture a
-- Subject (→ title) plus a longer Message. The Message had nowhere to persist —
-- a tasks row was only (title, due_at, completed_at) — so the Tasks table's
-- "Message" column always rendered blank after a refetch. This adds the backing
-- column so the message round-trips through create/update/list.

BEGIN;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS message text;

COMMENT ON COLUMN public.tasks.message IS 'Free-text task message/description, captured by the Actions → Task modal alongside the Subject (title).';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0028_tasks_message', now(), 'Add message text column to tasks')
ON CONFLICT (version) DO NOTHING;

COMMIT;
