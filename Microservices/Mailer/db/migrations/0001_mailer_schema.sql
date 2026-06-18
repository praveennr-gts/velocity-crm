-- 0001_mailer_schema.sql
-- Full mailer schema: replaces all MS SQL tables + Redis queues.
-- All queue tables use SELECT FOR UPDATE SKIP LOCKED for worker concurrency.

BEGIN;

CREATE SCHEMA IF NOT EXISTS mailer;

-- ── SMTP Configurations ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.smtp_configs (
  id                SERIAL PRIMARY KEY,
  org_id            TEXT,
  name              TEXT NOT NULL,
  host              TEXT NOT NULL,
  port              INTEGER NOT NULL DEFAULT 587,
  secure            BOOLEAN NOT NULL DEFAULT false,
  user_name         TEXT,
  password          TEXT,
  from_address      TEXT NOT NULL,
  reply_to          TEXT,
  is_default        BOOLEAN NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Mail Queue (outbox — replaces Redis mailqueue zset) ────────────────────
CREATE TABLE IF NOT EXISTS mailer.mail_queue (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type                TEXT NOT NULL DEFAULT 'transactional',
  status              INTEGER NOT NULL DEFAULT 0,
  to_address          TEXT NOT NULL,
  from_address        TEXT,
  reply_to            TEXT,
  cc_address          TEXT,
  bcc_address         TEXT,
  subject             TEXT,
  body                TEXT,
  body_text           TEXT,
  mobile_preview      TEXT,
  smtp_config_id      INTEGER REFERENCES mailer.smtp_configs(id),
  validation_guid     UUID,
  campaign_id         INTEGER,
  drip_email_id       INTEGER,
  notification_email_id INTEGER,
  id_message          TEXT,
  error_message       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_mail_queue_status ON mailer.mail_queue(status) WHERE status = 0;

-- ── SMTP Config settings ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Drip Email Queue ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.drip_email_queue (
  id                                    SERIAL PRIMARY KEY,
  org_id                                TEXT,
  id_account                            INTEGER,
  id_account_group                      INTEGER,
  id_agent                              INTEGER,
  id_website                            INTEGER,
  id_campaign                           INTEGER,
  account_name                          TEXT,
  authentication_token                  TEXT,
  subject                               TEXT NOT NULL,
  body                                  TEXT NOT NULL,
  from_address                          TEXT,
  cc_address                            TEXT,
  bcc_address                           TEXT,
  reply_to_address                      TEXT,
  id_contacts                           TEXT,
  id_status_groups                      TEXT,
  id_tag_groups                         TEXT,
  id_lead_type_groups                   TEXT,
  id_contact_type_groups                TEXT,
  include_children_contacts_only        BOOLEAN DEFAULT false,
  activity_comments                     TEXT,
  id_records                            TEXT,
  scheduled_at                          TIMESTAMPTZ,
  status                                INTEGER NOT NULL DEFAULT 0,
  contacts_total                        INTEGER DEFAULT 0,
  id_smtp_config                        INTEGER,
  public_access_token                   TEXT,
  campaign_public_access_url            TEXT,
  replace_campaign_public_access_url    BOOLEAN DEFAULT false,
  email_enable_unsubscription           BOOLEAN DEFAULT false,
  add_unsubscribe_to_parent_only        BOOLEAN DEFAULT false,
  unsubscribe                           TEXT,
  unsubscribe_text                      TEXT,
  prepend_view_in_browser               BOOLEAN DEFAULT false,
  view_in_browser_body                  TEXT,
  view_in_browser_text                  TEXT,
  powered_by                            TEXT,
  powered_by_text                       TEXT,
  track_open                            TEXT,
  track_open_text                       TEXT,
  track_click                           TEXT,
  footer_code                           TEXT,
  footer_code_text                      TEXT,
  footer_change                         BOOLEAN DEFAULT false,
  activity_type                         TEXT,
  exclude_unengaged_contacts            BOOLEAN DEFAULT false,
  created_at                            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_drip_email_queue_status ON mailer.drip_email_queue(status, scheduled_at);

-- ── Drip Email Contact Backlog (replaces Redis SET per drip) ───────────────
CREATE TABLE IF NOT EXISTS mailer.drip_email_contacts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drip_email_id   INTEGER NOT NULL REFERENCES mailer.drip_email_queue(id) ON DELETE CASCADE,
  contact_data    JSONB NOT NULL,
  status          INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_drip_contacts_queue ON mailer.drip_email_contacts(drip_email_id, status);

-- ── Notification Email Queue ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.notification_email (
  id                    SERIAL PRIMARY KEY,
  org_id                TEXT,
  id_account            INTEGER,
  id_account_group      INTEGER,
  id_notification_type  INTEGER NOT NULL,
  id_lead               INTEGER,
  id_user               INTEGER,
  id_agent              INTEGER,
  agent_email           TEXT,
  agent_name            TEXT,
  subject               TEXT,
  notification_data     JSONB,
  status                INTEGER NOT NULL DEFAULT 0,
  error_message         TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_email_status ON mailer.notification_email(status, id_notification_type) WHERE status = 0;

-- ── Notification Templates ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.notification_templates (
  id                    SERIAL PRIMARY KEY,
  id_notification_type  INTEGER NOT NULL,
  id_account            INTEGER NOT NULL DEFAULT 0,
  id_account_group      INTEGER NOT NULL DEFAULT 0,
  subject               TEXT NOT NULL,
  body                  TEXT NOT NULL,
  default_from          TEXT,
  default_cc            TEXT,
  default_bcc           TEXT,
  id_smtp_config        INTEGER,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id_notification_type, id_account, id_account_group)
);

-- ── SMS Contact Queue ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.sms_queue (
  id                SERIAL PRIMARY KEY,
  org_id            TEXT,
  id_account        INTEGER,
  id_account_group  INTEGER,
  to_phone_number   TEXT NOT NULL,
  body              TEXT NOT NULL,
  status            INTEGER NOT NULL DEFAULT 0,
  error_message     TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sms_queue_status ON mailer.sms_queue(status) WHERE status = 0;

-- ── SMS Notification Queue ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.sms_notification_queue (
  id                SERIAL PRIMARY KEY,
  org_id            TEXT,
  id_account        INTEGER,
  id_account_group  INTEGER,
  to_phone_numbers  TEXT NOT NULL,
  body              TEXT NOT NULL,
  attachments       TEXT,
  status            INTEGER NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sms_notification_status ON mailer.sms_notification_queue(status) WHERE status = 0;

-- ── Message Queue (email/SMS to agents) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.message_queue (
  id                    SERIAL PRIMARY KEY,
  org_id                TEXT,
  id_account            INTEGER,
  id_account_group      INTEGER,
  id_app_user_context   INTEGER,
  id_agents             TEXT NOT NULL,
  message_via           INTEGER NOT NULL DEFAULT 10,
  body                  TEXT NOT NULL,
  authentication_token  TEXT,
  status                INTEGER NOT NULL DEFAULT 0,
  process_count         INTEGER DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_message_queue_status ON mailer.message_queue(status) WHERE status = 0;

-- ── Email Tracking ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.email_tracking (
  id              BIGSERIAL PRIMARY KEY,
  validation_guid UUID NOT NULL,
  action          TEXT NOT NULL,
  redirect_url    TEXT,
  listing_id      TEXT,
  custom_tracking TEXT,
  ip_address      TEXT,
  user_agent      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_tracking_guid ON mailer.email_tracking(validation_guid);

-- ── Email Unsubscribes ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.email_unsubscribes (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  validation_guid   UUID NOT NULL,
  contact_email     TEXT,
  id_agent          TEXT,
  unsubscribed_from TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_unsubscribes_guid ON mailer.email_unsubscribes(validation_guid);
CREATE UNIQUE INDEX IF NOT EXISTS idx_unsubscribes_email_agent ON mailer.email_unsubscribes(contact_email, id_agent) WHERE contact_email IS NOT NULL;

-- ── Campaign Emails (stats + activity tracking) ────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.campaign_emails (
  id                BIGSERIAL PRIMARY KEY,
  id_campaign       INTEGER NOT NULL,
  id_contact        INTEGER,
  id_agent          INTEGER,
  id_drip_email     INTEGER,
  id_account_group  INTEGER,
  id_account        INTEGER,
  id_website        INTEGER,
  to_address        TEXT,
  from_address      TEXT,
  subject           TEXT,
  validation_guid   UUID,
  id_message        TEXT,
  validation_status INTEGER DEFAULT 0,
  activity_type     TEXT,
  id_records        TEXT,
  contact_name      TEXT,
  contact_email     TEXT,
  contact_phone     TEXT,
  comments          TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_campaign_emails_campaign ON mailer.campaign_emails(id_campaign);
CREATE INDEX IF NOT EXISTS idx_campaign_emails_guid ON mailer.campaign_emails(validation_guid) WHERE validation_guid IS NOT NULL;

-- ── Lead Routing ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.lead_routing (
  id                  SERIAL PRIMARY KEY,
  id_lead             INTEGER NOT NULL,
  verification_code   TEXT UNIQUE,
  id_contact          INTEGER DEFAULT 0,
  host                TEXT DEFAULT 'crm.gabriels.net',
  seq                 INTEGER NOT NULL DEFAULT 1,
  status              INTEGER NOT NULL DEFAULT 0,
  acknowledged_at     TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_routing_code ON mailer.lead_routing(verification_code) WHERE verification_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_routing_status ON mailer.lead_routing(status) WHERE status = 0;

-- ── Staff Routing ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.staff_routing (
  id                  SERIAL PRIMARY KEY,
  id_task             INTEGER NOT NULL,
  verification_code   TEXT UNIQUE,
  host                TEXT DEFAULT 'crm.gabriels.net',
  status              INTEGER NOT NULL DEFAULT 0,
  result_data         JSONB,
  acknowledged_at     TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Task Reviews ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.task_reviews (
  id                  SERIAL PRIMARY KEY,
  id_task             INTEGER NOT NULL,
  review_by           INTEGER,
  rating              INTEGER,
  comments            TEXT,
  verification_code   TEXT UNIQUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_reviews_code ON mailer.task_reviews(verification_code) WHERE verification_code IS NOT NULL;

-- ── Testimonial Queue ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.testimonial_queue (
  id                SERIAL PRIMARY KEY,
  id_testimonial    INTEGER NOT NULL UNIQUE,
  template_key      TEXT,
  status            INTEGER NOT NULL DEFAULT 0,
  data              JSONB,
  error_message     TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_testimonial_status ON mailer.testimonial_queue(status) WHERE status = 0;

-- ── SES Bounce/Complaint Log ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.ses_events (
  id            BIGSERIAL PRIMARY KEY,
  event_type    TEXT NOT NULL,
  message_id    TEXT,
  recipients    JSONB,
  raw_payload   JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── SendGrid Event Log ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.sendgrid_events (
  id            BIGSERIAL PRIMARY KEY,
  event_type    TEXT NOT NULL,
  email         TEXT,
  sg_message_id TEXT,
  raw_payload   JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── schema_migrations ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mailer.schema_migrations (
  version     TEXT PRIMARY KEY,
  description TEXT,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO mailer.schema_migrations (version, description)
VALUES ('0001', 'Initial mailer schema — PostgreSQL port from MS SQL + Redis')
ON CONFLICT (version) DO NOTHING;

COMMIT;
