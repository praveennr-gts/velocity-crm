-- 0017_contact_sync_tokens.sql
-- Stores the Google / Microsoft People API syncToken per agent so subsequent
-- pulls are incremental (only contacts changed since the last sync) instead
-- of full-pulling 100 contacts every time.
--
-- Spec: SYNC_BACKEND_HANDOFF.md §3b — "Use People API syncToken so each
-- on-open pull is incremental and fast/cheap."

CREATE TABLE IF NOT EXISTS public.contact_sync_tokens (
  id          UUID        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id      UUID        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id    UUID        NOT NULL REFERENCES public.agents(id)        ON DELETE CASCADE,
  provider    TEXT        NOT NULL CHECK (provider IN ('gmail', 'microsoft365')),
  sync_token  TEXT,                          -- null until first successful pull
  synced_at   TIMESTAMPTZ,                   -- timestamp of the last successful pull
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_contact_sync_tokens_agent_provider UNIQUE (agent_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_contact_sync_tokens_agent
  ON public.contact_sync_tokens (agent_id);

CREATE INDEX IF NOT EXISTS idx_contact_sync_tokens_org
  ON public.contact_sync_tokens (org_id);

CREATE TRIGGER contact_sync_tokens_set_updated_at
  BEFORE UPDATE ON public.contact_sync_tokens
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  public.contact_sync_tokens            IS 'People API syncToken per agent per provider — enables incremental contact pulls.';
COMMENT ON COLUMN public.contact_sync_tokens.sync_token IS 'Opaque token returned by the People API. Pass on next pull to get only changes.';
COMMENT ON COLUMN public.contact_sync_tokens.synced_at  IS 'Timestamp of the last successful pull. Used to display "last synced" in the UI.';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0017_contact_sync_tokens',
  now(),
  'Contact sync tokens table — incremental People API pulls via syncToken'
)
ON CONFLICT (version) DO NOTHING;
