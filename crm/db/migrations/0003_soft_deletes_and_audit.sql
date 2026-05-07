-- ============================================================================
-- Velocity CRM — 0003_soft_deletes_and_audit
--
-- Adds two enterprise-grade concerns:
--
-- 1. Soft deletes via `deleted_at TIMESTAMPTZ` on user-facing tables. Hot
--    indexes are partial (WHERE deleted_at IS NULL) so live queries pay zero
--    cost for deleted rows while audit/recovery queries can still see them.
--
-- 2. `audit_events` — an append-only log of mutations across the CRM.
--    Required for SOC 2, fair-housing review, dispute resolution, and basic
--    customer-support debugging. Designed to be written by the application
--    layer (or a future row-level trigger) and never updated.
-- ============================================================================

BEGIN;

-- ============================================================================
-- SOFT DELETES
-- ============================================================================

ALTER TABLE contacts    ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE people      ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE activities  ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE leads       ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE attachments ADD COLUMN deleted_at TIMESTAMPTZ;

COMMENT ON COLUMN contacts.deleted_at    IS 'Soft-delete timestamp. NULL = live row. Application filters via WHERE deleted_at IS NULL.';
COMMENT ON COLUMN people.deleted_at      IS 'Soft-delete timestamp. NULL = live row.';
COMMENT ON COLUMN activities.deleted_at  IS 'Soft-delete timestamp. NULL = live row.';
COMMENT ON COLUMN leads.deleted_at       IS 'Soft-delete timestamp. NULL = live row.';
COMMENT ON COLUMN attachments.deleted_at IS 'Soft-delete timestamp. NULL = live row.';

-- ── Partial indexes for live rows (zero cost on deleted rows) ──────────────
-- Drop and recreate the hot composite indexes as partial indexes restricted
-- to live rows. This gives O(live_rows) lookups regardless of how much
-- soft-deleted history accumulates.
DROP INDEX IF EXISTS contacts_org_agent_idx;
DROP INDEX IF EXISTS contacts_org_status_idx;
DROP INDEX IF EXISTS contacts_org_last_contact_idx;
DROP INDEX IF EXISTS activities_org_agent_d_idx;
DROP INDEX IF EXISTS activities_org_planned_idx;
DROP INDEX IF EXISTS leads_org_received_idx;
DROP INDEX IF EXISTS leads_org_status_idx;

CREATE INDEX contacts_org_agent_live_idx
  ON contacts (org_id, agent_id) WHERE deleted_at IS NULL;
CREATE INDEX contacts_org_status_live_idx
  ON contacts (org_id, agent_id, status) WHERE deleted_at IS NULL;
CREATE INDEX contacts_org_last_contact_live_idx
  ON contacts (org_id, agent_id, last_contact DESC NULLS LAST) WHERE deleted_at IS NULL;

CREATE INDEX activities_org_agent_d_live_idx
  ON activities (org_id, agent_id, d DESC) WHERE deleted_at IS NULL;
CREATE INDEX activities_org_planned_live_idx
  ON activities (org_id, agent_id, dt) WHERE deleted_at IS NULL AND status = 'planned';

CREATE INDEX leads_org_received_live_idx
  ON leads (org_id, agent_id, received_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX leads_org_status_live_idx
  ON leads (org_id, agent_id, status) WHERE deleted_at IS NULL;

-- Hard-delete reaper (optional, to be scheduled by ops):
--   DELETE FROM contacts   WHERE deleted_at < now() - INTERVAL '30 days';
--   DELETE FROM activities WHERE deleted_at < now() - INTERVAL '30 days';
--   DELETE FROM leads      WHERE deleted_at < now() - INTERVAL '30 days';
-- Run as a nightly cron from the application layer once a retention policy
-- is decided. Audit events are NEVER reaped.

-- ============================================================================
-- AUDIT LOG
-- ============================================================================
-- Append-only. No FKs (entity may be soft-deleted or hard-deleted later);
-- audit history must survive its subjects. Written by the application layer
-- on every mutation. Queries scope by (org_id, ts) for tenant-isolated reads.

CREATE TABLE audit_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID NOT NULL,
  actor_agent_id  UUID,                -- NULL for system / scheduled actions
  actor_label     TEXT,                -- denormalized name/email at time of action
  action          TEXT NOT NULL,       -- create | update | delete | restore | login | sync | other
  entity_type     TEXT NOT NULL,       -- contact | activity | lead | attachment | person | sync | session
  entity_id       UUID,                -- NULL allowed for entity-less events (login, sync)
  before          JSONB,               -- previous row (for update / delete)
  after           JSONB,               -- new row (for create / update)
  metadata        JSONB,               -- request id, ip, user-agent, route, etc.
  ts              TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_audit_org   FOREIGN KEY (org_id)         REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT ck_audit_action CHECK (action IN ('create','update','delete','restore','login','sync','other'))
);

CREATE INDEX audit_events_org_ts_idx        ON audit_events (org_id, ts DESC);
CREATE INDEX audit_events_actor_ts_idx      ON audit_events (org_id, actor_agent_id, ts DESC) WHERE actor_agent_id IS NOT NULL;
CREATE INDEX audit_events_entity_ts_idx     ON audit_events (org_id, entity_type, entity_id, ts DESC) WHERE entity_id IS NOT NULL;
CREATE INDEX audit_events_action_ts_idx     ON audit_events (org_id, action, ts DESC);
-- BRIN index on ts for fast retention scans (delete events older than N days).
CREATE INDEX audit_events_ts_brin_idx       ON audit_events USING BRIN (ts);

COMMENT ON TABLE  audit_events IS 'Append-only audit log. Records every mutation across the CRM with before/after snapshots. Survives entity deletion. Required for SOC 2, fair-housing review, and dispute resolution.';
COMMENT ON COLUMN audit_events.actor_agent_id IS 'The agent who performed the action. NULL for system actions (background sync, retention reaper, etc.).';
COMMENT ON COLUMN audit_events.actor_label    IS 'Denormalized actor name/email at the time of action; preserved even if the agent is later renamed or deleted.';
COMMENT ON COLUMN audit_events.action         IS 'create | update | delete | restore | login | sync | other.';
COMMENT ON COLUMN audit_events.entity_type    IS 'Logical entity name (contact, activity, lead, etc.) — not a hard FK so audit survives entity hard-delete.';
COMMENT ON COLUMN audit_events.before         IS 'JSONB snapshot of the row before the change (NULL on create).';
COMMENT ON COLUMN audit_events.after          IS 'JSONB snapshot of the row after the change (NULL on delete).';
COMMENT ON COLUMN audit_events.metadata       IS 'Request context: request_id, ip, user_agent, route, etc.';

-- ── Reject UPDATEs and DELETEs from the application path ──────────────────
-- audit_events is append-only by convention. A trigger blocks accidental
-- modification. Operators with direct DB access can disable this trigger
-- intentionally for legal hold / compliance work; that itself is auditable.
CREATE OR REPLACE FUNCTION audit_events_immutable() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only; UPDATE/DELETE is not allowed';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_events_no_update
  BEFORE UPDATE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION audit_events_immutable();

CREATE TRIGGER audit_events_no_delete
  BEFORE DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION audit_events_immutable();

-- ── Record migration ──────────────────────────────────────────────────────
INSERT INTO schema_migrations (version, description) VALUES
  ('0003_soft_deletes_and_audit', 'Soft delete (deleted_at) on user-facing tables with partial live indexes; append-only audit_events log.');

COMMIT;
