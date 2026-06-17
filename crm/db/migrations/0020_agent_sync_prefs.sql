-- 0020_agent_sync_prefs.sql
-- Per-agent sync preferences — durable server-side storage for preferences
-- that are currently persisted in localStorage only (lost on device change).
--
-- Preference: contact_push_opt_in
--   null  = agent has never decided (first-time consent prompt will show)
--   true  = agent consented to auto-create their CRM contacts in the provider
--   false = agent declined (no push; pulling provider→CRM still active)
--
-- One row per agent (not per provider — the push opt-in is a CRM-wide
-- preference, not provider-specific). Upserted on every preference change.

CREATE TABLE IF NOT EXISTS public.agent_sync_prefs (
  id                   UUID        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id               UUID        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id             UUID        NOT NULL REFERENCES public.agents(id)        ON DELETE CASCADE,
  contact_push_opt_in  BOOLEAN,    -- null = undecided | true = opted in | false = opted out
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_agent_sync_prefs_agent UNIQUE (agent_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_sync_prefs_org_id
  ON public.agent_sync_prefs (org_id);

CREATE TRIGGER agent_sync_prefs_set_updated_at
  BEFORE UPDATE ON public.agent_sync_prefs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  public.agent_sync_prefs                          IS 'Per-agent sync preferences (contact push opt-in, extensible). Durable replacement for localStorage-only storage.';
COMMENT ON COLUMN public.agent_sync_prefs.contact_push_opt_in      IS 'null = never decided (show consent); true = push CRM contacts to provider; false = pull only.';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0020_agent_sync_prefs',
  now(),
  'Per-agent sync preferences table — durable server-side contactPushOptIn (replaces localStorage)'
)
ON CONFLICT (version) DO NOTHING;
