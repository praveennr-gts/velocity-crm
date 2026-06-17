-- 0021_rename_user_sync_prefs.sql
-- Rename agent_sync_prefs → user_sync_prefs and agent_id → user_id.
-- Both agents and brokers are rows in public.app_user — "agent" was wrong.
-- Table had 0 rows at time of rename (created same day, no production data).

ALTER TABLE public.agent_sync_prefs
  RENAME TO user_sync_prefs;

ALTER TABLE public.user_sync_prefs
  RENAME COLUMN agent_id TO user_id;

ALTER INDEX IF EXISTS uq_agent_sync_prefs_agent
  RENAME TO uq_user_sync_prefs_user;

ALTER INDEX IF EXISTS idx_agent_sync_prefs_org_id
  RENAME TO idx_user_sync_prefs_org_id;

ALTER TRIGGER agent_sync_prefs_set_updated_at
  ON public.user_sync_prefs
  RENAME TO user_sync_prefs_set_updated_at;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0021_rename_user_sync_prefs',
  now(),
  'Rename agent_sync_prefs → user_sync_prefs, agent_id → user_id (agents and brokers both live in app_user)'
)
ON CONFLICT (version) DO NOTHING;
