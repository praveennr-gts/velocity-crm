-- Migration: 0039_email_signature
-- Add email_signature to app_user so agents can persist a default signature
-- across devices (replaces localStorage storage in the email composer).

BEGIN;

ALTER TABLE public.app_user
  ADD COLUMN IF NOT EXISTS email_signature TEXT NULL;

INSERT INTO schema_migrations (version, description)
  VALUES ('0039_email_signature', 'Add email_signature to app_user');

COMMIT;
