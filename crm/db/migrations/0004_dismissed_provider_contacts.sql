-- ============================================================================
-- Velocity CRM — 0004_dismissed_provider_contacts
--
-- Backend storage for the "dismissed" sync blocklist. Previously held in
-- browser localStorage as a JSON array of provider record IDs, which had two
-- problems:
--
--   1. Single-device only — dismissing on a laptop didn't persist on a phone.
--   2. Couldn't be migrated cleanly later without a stop-the-world coordination
--      across logged-in browsers.
--
-- This table is the source of truth. Each row is one (agent, provider record)
-- pair the agent has marked as "do not show in sync column." Insertion is
-- idempotent via the unique composite key — re-dismissing is a no-op.
--
-- IMPORTANT: this table also serves as the import blocklist (see contacts-page
-- save-import flow which calls addDismissed on imported syncIds). That dual
-- purpose is intentional — the filter logic in doSyncContacts uses this set
-- to skip both genuine dismissals AND already-imported contacts. The
-- "Dismissed" view distinguishes between the two by joining against contacts
-- (rows with a CRM match are imports, not user dismissals).
-- ============================================================================

BEGIN;

CREATE TABLE dismissed_provider_contacts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id      UUID NOT NULL REFERENCES agents(id)         ON DELETE CASCADE,
  provider      TEXT NOT NULL,
  provider_id   TEXT NOT NULL,
  dismissed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_dismissed_per_agent_provider UNIQUE (agent_id, provider, provider_id),
  CONSTRAINT ck_dismissed_provider CHECK (provider IN ('gmail','microsoft365'))
);

-- Hot read path: "give me all dismissed IDs for this agent on this provider"
-- runs on every sync pull. The unique constraint above gives us that lookup
-- for free, but the explicit composite index below also covers org-scoped
-- admin queries (e.g. "all dismissals across an org" for support).
CREATE INDEX dismissed_org_agent_idx
  ON dismissed_provider_contacts (org_id, agent_id, provider);

-- BRIN on dismissed_at for cheap retention scans if a TTL policy is ever
-- applied (today: dismissals are sticky forever).
CREATE INDEX dismissed_at_brin_idx
  ON dismissed_provider_contacts USING BRIN (dismissed_at);

COMMENT ON TABLE  dismissed_provider_contacts IS 'Per-agent blocklist of provider contact IDs to skip during sync. Idempotent on (agent_id, provider, provider_id).';
COMMENT ON COLUMN dismissed_provider_contacts.provider     IS 'Source provider — gmail | microsoft365.';
COMMENT ON COLUMN dismissed_provider_contacts.provider_id  IS 'Provider-native record ID (e.g. people/c12345 for Google, GraphID for Microsoft).';
COMMENT ON COLUMN dismissed_provider_contacts.dismissed_at IS 'When the agent dismissed this record. Sticky — no TTL today.';

INSERT INTO schema_migrations (version, description) VALUES
  ('0004_dismissed_provider_contacts', 'Backend storage for per-agent sync dismissals (replaces localStorage syncDismissed set).');

COMMIT;
