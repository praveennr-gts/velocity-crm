-- 0026_email_outbox.sql
-- Agent-sent email outbox — CRM-owned table, processed by the Mailer microservice.
-- Activity is logged on confirmed delivery (SendGrid webhook), not at enqueue time.

BEGIN;

CREATE TABLE IF NOT EXISTS public.email_outbox (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id           UUID        NOT NULL REFERENCES public.organizations(id),
  agent_id         UUID        NOT NULL REFERENCES public.app_user(id),
  contact_id       UUID        NULL REFERENCES public.contacts(id) ON DELETE SET NULL,

  -- Addressing
  to_address       TEXT        NOT NULL,
  from_address     TEXT        NOT NULL DEFAULT 'crm@suite.gabriels.ai',
  reply_to         TEXT        NULL,
  subject          TEXT        NOT NULL,
  body_html        TEXT        NOT NULL,
  body_text        TEXT        NULL,

  -- Transport routing
  transport        TEXT        NOT NULL DEFAULT 'smtp',
  smtp_config_id   INTEGER     NULL,

  -- Delivery state
  status           TEXT        NOT NULL DEFAULT 'queued',
  sg_message_id    TEXT        NULL,
  retry_count      INTEGER     NOT NULL DEFAULT 0,
  next_retry_at    TIMESTAMPTZ NULL,
  sent_at          TIMESTAMPTZ NULL,
  error_message    TEXT        NULL,
  activity_logged  BOOLEAN     NOT NULL DEFAULT FALSE,

  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_email_outbox_status    CHECK (status    IN ('queued','sending','sent','bounced','failed','cancelled')),
  CONSTRAINT chk_email_outbox_transport CHECK (transport IN ('sendgrid','smtp'))
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_org_agent
  ON public.email_outbox (org_id, agent_id);

CREATE INDEX IF NOT EXISTS idx_email_outbox_contact
  ON public.email_outbox (contact_id) WHERE contact_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_outbox_worker
  ON public.email_outbox (status, next_retry_at)
  WHERE status IN ('queued', 'sending');

CREATE UNIQUE INDEX IF NOT EXISTS uq_email_outbox_sg_message
  ON public.email_outbox (sg_message_id) WHERE sg_message_id IS NOT NULL;

CREATE TRIGGER set_email_outbox_updated_at
  BEFORE UPDATE ON public.email_outbox
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMIT;
