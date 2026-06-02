-- 0023_agents_auth_columns.sql
-- The .NET CredentialRepository.SelectJoin reads several columns from
-- public.agents that exist on staging/prod but are absent from the repo's
-- migration history. This migration adds them idempotently (IF NOT EXISTS)
-- so local dev databases can boot and authenticate without pointing at RDS.
--
-- Safe to apply on staging/prod — all ALTER TABLE calls are no-ops if the
-- column already exists.

BEGIN;

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS first_name         VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_name          VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS record_type        SMALLINT     NOT NULL DEFAULT 2,   -- 2=agent 3=admin/broker 4=virtual
  ADD COLUMN IF NOT EXISTS crm_enabled        BOOLEAN      NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS authorize_login_as BOOLEAN      NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS role_id            INTEGER      REFERENCES public.roles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS role_name          TEXT,
  ADD COLUMN IF NOT EXISTS deleted_at         TIMESTAMPTZ;

-- Backfill first_name / last_name from existing denormalised `name` column
-- for any rows that still have the default empty string.
UPDATE public.agents
SET
  first_name = split_part(name, ' ', 1),
  last_name  = CASE
                 WHEN position(' ' IN name) > 0
                 THEN substring(name FROM position(' ' IN name) + 1)
                 ELSE ''
               END
WHERE first_name = '' AND name IS NOT NULL AND name <> '';

CREATE INDEX IF NOT EXISTS idx_agents_deleted_at
  ON public.agents (deleted_at)
  WHERE deleted_at IS NULL;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0023_agents_auth_columns', now(),
        'Add first_name/last_name/record_type/crm_enabled/authorize_login_as/role_id/role_name/deleted_at to agents; backfill names')
ON CONFLICT (version) DO NOTHING;

COMMIT;
