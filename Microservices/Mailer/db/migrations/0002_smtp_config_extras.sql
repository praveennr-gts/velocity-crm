-- 0002_smtp_config_extras.sql
-- Adds columns to mailer.smtp_configs needed to faithfully carry over
-- all fields from the legacy MS SQL Configuration_CustomSMTP table.
-- Also adds legacy_id so we can preserve IdSMTPConfig=0,1,2... references
-- that are stored in drip campaigns, notification templates, etc.

BEGIN;

ALTER TABLE mailer.smtp_configs
  ADD COLUMN IF NOT EXISTS legacy_id          INTEGER UNIQUE,
  ADD COLUMN IF NOT EXISTS service_type       TEXT,
  ADD COLUMN IF NOT EXISTS overridden_from    TEXT,
  ADD COLUMN IF NOT EXISTS configuration_set  TEXT,
  ADD COLUMN IF NOT EXISTS id_account         INTEGER,
  ADD COLUMN IF NOT EXISTS id_account_group   INTEGER,
  ADD COLUMN IF NOT EXISTS greeting_timeout_ms INTEGER,
  ADD COLUMN IF NOT EXISTS socket_timeout_ms  INTEGER;

COMMENT ON COLUMN mailer.smtp_configs.legacy_id IS
  'Original IdSMTPConfig from MS SQL Configuration_CustomSMTP. 0 = system default.';
COMMENT ON COLUMN mailer.smtp_configs.configuration_set IS
  'AWS SES configuration set name for dedicated IP pools.';

-- Index so smtp.ts can do: WHERE legacy_id = $1
CREATE INDEX IF NOT EXISTS idx_smtp_configs_legacy_id
  ON mailer.smtp_configs(legacy_id);

-- ── settings table: canonical home for env-level values ───────────────────
-- Already created in 0001; just seed the known keys here if missing.
INSERT INTO mailer.settings (key, value)
  VALUES ('NotificationIdSMTPConfig', '0')
  ON CONFLICT (key) DO NOTHING;

INSERT INTO mailer.schema_migrations (version, description)
  VALUES ('0002', 'smtp_config_extras — legacy_id, service_type, configuration_set, extra timeout columns')
  ON CONFLICT (version) DO NOTHING;

COMMIT;
