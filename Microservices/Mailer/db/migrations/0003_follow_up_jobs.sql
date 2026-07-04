-- 0003_follow_up_jobs.sql
-- Creates mailer.follow_up_jobs used by the 30-minute follow-up scheduler.
-- Each row configures one follow-up sweep for a website/account combination.
-- Starts empty — no jobs are active by default.

BEGIN;

DO $$ BEGIN
  CREATE TYPE mailer.follow_up_type AS ENUM ('Daily', 'Weekly', 'Monthly');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS mailer.follow_up_jobs (
  id                SERIAL PRIMARY KEY,
  org_id            TEXT,
  id_website        INTEGER NOT NULL,
  id_account        INTEGER NOT NULL,
  id_account_group  INTEGER NOT NULL,
  type              mailer.follow_up_type NOT NULL,
  threshold_days    INTEGER NOT NULL DEFAULT 7,
  account_hierarchy TEXT,
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_follow_up_jobs_threshold CHECK (threshold_days > 0)
);

CREATE INDEX IF NOT EXISTS idx_follow_up_jobs_active
  ON mailer.follow_up_jobs (id_website, id_account_group) WHERE is_active = true;

INSERT INTO mailer.schema_migrations (version, description)
VALUES ('0003', 'Add mailer.follow_up_jobs for scheduled follow-up notification sweeps')
ON CONFLICT (version) DO NOTHING;

COMMIT;
