-- Extend organizations with client type and subscription tracking.
--
-- client_type:
--   'direct'     = onboarded via business agreement; dedicated MLS feed; we manage setup.
--   'registered' = self-registered via BWS registration page; global MLS data; self-serve.
--
-- Default is 'direct' so all existing organizations are classified correctly with no
-- data changes required. subscription_status and registered_at are only meaningful for
-- 'registered' orgs and are NULL for 'direct' clients.

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS client_type         TEXT        NOT NULL DEFAULT 'direct',
  ADD COLUMN IF NOT EXISTS subscription_status TEXT        NULL,
  ADD COLUMN IF NOT EXISTS registered_at       TIMESTAMPTZ NULL;

ALTER TABLE public.organizations
  ADD CONSTRAINT chk_organizations_client_type
    CHECK (client_type IN ('direct', 'registered'));

ALTER TABLE public.organizations
  ADD CONSTRAINT chk_organizations_subscription_status
    CHECK (
      subscription_status IS NULL OR
      subscription_status IN ('trial', 'active', 'suspended', 'cancelled')
    );

CREATE INDEX IF NOT EXISTS idx_organizations_client_type
  ON public.organizations (client_type);
