-- Per-user MLS subscription table.
--
-- Stores which MLSs a registered (BWS) user is subscribed to, along with their
-- confirmed agent identity within each MLS. One row per (user, MLS) pair.
--
-- Data source for ES queries:
--   mls_id       → selects the index: listings-global-mls-{mls_id},
--                  agents-global-mls-{mls_id}-v1, offices-global-mls-{mls_id}-v1
--   es_agent_id  → agents.id in the agent index; used to scope agent's listings.
--   es_office_id → meta.mlsOfficeId ({mls_id}_{office_id}) in the agent index;
--                  used to scope the office's agents and listings.
--
-- es_agent_id is resolved by the user during registration or the MLS add flow:
--   the user searches the ES agent index by name/email, confirms "that's me",
--   and the system stores the agents.id from that confirmed record.
-- es_office_id is auto-extracted from the same confirmed ES agent record.
--
-- is_primary: the user's default MLS for listings/contacts views. Exactly one
--   row per user should be primary; enforced at application level (not DB).
--   The first MLS added is set as primary by default.
--
-- status:
--   'active'    = subscription live.
--   'pending'   = awaiting MLS access confirmation (e.g. re-verification needed).
--   'suspended' = subscription paused by admin.

CREATE TABLE IF NOT EXISTS public.user_mls_subscriptions (
  id            UUID        NOT NULL DEFAULT gen_random_uuid(),
  org_id        UUID        NOT NULL,
  user_id       UUID        NOT NULL,
  mls_id        TEXT        NOT NULL,
  mls_name      TEXT        NULL,
  es_agent_id   TEXT        NULL,
  es_office_id  TEXT        NULL,
  is_primary    BOOLEAN     NOT NULL DEFAULT false,
  status        TEXT        NOT NULL DEFAULT 'active',
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT user_mls_subscriptions_pkey
    PRIMARY KEY (id),

  CONSTRAINT fk_user_mls_subscriptions_org
    FOREIGN KEY (org_id)
    REFERENCES public.organizations(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_user_mls_subscriptions_user
    FOREIGN KEY (user_id)
    REFERENCES public.app_user(id)
    ON DELETE CASCADE,

  CONSTRAINT uq_user_mls_subscriptions_user_mls
    UNIQUE (user_id, mls_id),

  CONSTRAINT chk_user_mls_subscriptions_status
    CHECK (status IN ('active', 'pending', 'suspended'))
);

CREATE INDEX IF NOT EXISTS idx_user_mls_subscriptions_org_id
  ON public.user_mls_subscriptions (org_id);

CREATE INDEX IF NOT EXISTS idx_user_mls_subscriptions_user_id
  ON public.user_mls_subscriptions (user_id);

-- Fast lookup of all subscribers for a given MLS (admin/analytics queries).
CREATE INDEX IF NOT EXISTS idx_user_mls_subscriptions_mls_id
  ON public.user_mls_subscriptions (mls_id);

CREATE TRIGGER user_mls_subscriptions_set_updated_at
  BEFORE UPDATE ON public.user_mls_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
