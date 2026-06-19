-- 0032_email_outbox_cc_bcc.sql
-- Add cc / bcc address arrays to email_outbox.
-- Also corrects the transport column default from 'smtp' to 'sendgrid'
-- to match the SendEmailRequest model default and the product decision.

BEGIN;

ALTER TABLE public.email_outbox
  ADD COLUMN IF NOT EXISTS cc  TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS bcc TEXT[] NOT NULL DEFAULT '{}';

-- Schema had DEFAULT 'smtp' but the request model and SendGrid intent both
-- default to 'sendgrid'. Align the column so existing rows and new inserts
-- that omit the field both land on the right transport.
ALTER TABLE public.email_outbox
  ALTER COLUMN transport SET DEFAULT 'sendgrid';

INSERT INTO schema_migrations (version, description)
VALUES ('0032', 'email_outbox_cc_bcc — cc/bcc arrays + fix transport default to sendgrid')
ON CONFLICT (version) DO NOTHING;

COMMIT;
