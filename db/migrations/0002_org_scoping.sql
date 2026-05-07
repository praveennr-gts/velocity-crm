-- ============================================================================
-- Velocity CRM — 0002_org_scoping
-- Adds multi-tenant `org_id` to every per-tenant table, plus an
-- `organizations` table that mirrors the host platform's tenant id.
--
-- Hierarchy: organization → agents → contacts/activities/etc.
-- All queries scope by (org_id, agent_id) for both performance (composite
-- indexes) and as the primary multi-tenant boundary.
--
-- Notes for the dev team:
--   • `org_id` here is a UUID. If your host platform uses a different type
--     (bigint, slug), replace UUID with that type AND store the platform id
--     in `organizations.external_id`. Default chosen for portability.
--   • RLS policies are intentionally NOT created here. App-level scoping
--     via parameterized queries is the v1 enforcement; RLS can be layered
--     on top later as defense-in-depth without schema changes.
--   • `people` does not get its own org_id. It inherits scope through
--     `contact_id` to avoid denormalization drift.
-- ============================================================================

BEGIN;

-- ── organizations (tenant root) ─────────────────────────────────────────────
CREATE TABLE organizations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id  TEXT UNIQUE,           -- host-platform tenant id
  name         TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER organizations_set_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
COMMENT ON TABLE  organizations IS 'Tenants. Mirrors a tenant from the host platform; identity lives there, this table is a local cache.';
COMMENT ON COLUMN organizations.external_id IS 'Host-platform tenant id. Typically the JWT `org` claim.';

-- ── Add org_id everywhere ───────────────────────────────────────────────────
-- NOT NULL is added in two steps so this migration is safe to run on a
-- non-empty database (the dev team may need to pre-populate org_id with a
-- one-time backfill before flipping NOT NULL). On a fresh database this is
-- effectively atomic.

ALTER TABLE agents        ADD COLUMN org_id UUID;
ALTER TABLE tags          ADD COLUMN org_id UUID;
ALTER TABLE groups        ADD COLUMN org_id UUID;
ALTER TABLE sources       ADD COLUMN org_id UUID;
ALTER TABLE contact_types ADD COLUMN org_id UUID;
ALTER TABLE contacts      ADD COLUMN org_id UUID;
ALTER TABLE activities    ADD COLUMN org_id UUID;
ALTER TABLE attachments   ADD COLUMN org_id UUID;
ALTER TABLE leads         ADD COLUMN org_id UUID;
ALTER TABLE sync_state    ADD COLUMN org_id UUID;

-- (BACKFILL STEP — run before flipping NOT NULL on existing data.)
-- For a fresh DB, no rows exist; we skip the backfill and proceed.

ALTER TABLE agents        ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE tags          ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE groups        ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE sources       ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE contact_types ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE contacts      ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE activities    ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE attachments   ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE leads         ALTER COLUMN org_id SET NOT NULL;
ALTER TABLE sync_state    ALTER COLUMN org_id SET NOT NULL;

-- ── Foreign keys back to organizations ──────────────────────────────────────
ALTER TABLE agents        ADD CONSTRAINT fk_agents_org        FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE tags          ADD CONSTRAINT fk_tags_org          FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE groups        ADD CONSTRAINT fk_groups_org        FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE sources       ADD CONSTRAINT fk_sources_org       FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE contact_types ADD CONSTRAINT fk_contact_types_org FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE contacts      ADD CONSTRAINT fk_contacts_org      FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE activities    ADD CONSTRAINT fk_activities_org    FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE attachments   ADD CONSTRAINT fk_attachments_org   FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE leads         ADD CONSTRAINT fk_leads_org         FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE sync_state    ADD CONSTRAINT fk_sync_state_org    FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- ── Composite indexes (org_id leads every hot query) ───────────────────────
-- Drop the old single-column agent indexes that are now superseded by the
-- composite (org_id, agent_id, …) variants.
DROP INDEX IF EXISTS contacts_agent_idx;
DROP INDEX IF EXISTS contacts_email_lower_idx;
DROP INDEX IF EXISTS contacts_status_idx;
DROP INDEX IF EXISTS contacts_last_contact_idx;
DROP INDEX IF EXISTS activities_agent_d_idx;
DROP INDEX IF EXISTS activities_planned_idx;
DROP INDEX IF EXISTS leads_agent_received_idx;
DROP INDEX IF EXISTS leads_status_idx;

CREATE INDEX contacts_org_agent_idx          ON contacts (org_id, agent_id);
CREATE INDEX contacts_org_email_lower_idx    ON contacts (org_id, agent_id, lower(email));
CREATE INDEX contacts_org_status_idx         ON contacts (org_id, agent_id, status);
CREATE INDEX contacts_org_last_contact_idx   ON contacts (org_id, agent_id, last_contact DESC NULLS LAST);

CREATE INDEX activities_org_agent_d_idx      ON activities (org_id, agent_id, d DESC);
CREATE INDEX activities_org_planned_idx      ON activities (org_id, agent_id, dt) WHERE status = 'planned';

CREATE INDEX leads_org_received_idx          ON leads (org_id, agent_id, received_at DESC);
CREATE INDEX leads_org_status_idx            ON leads (org_id, agent_id, status);

-- Catalog uniqueness now scoped by (org_id, agent_id, label) so two agents in
-- different orgs can each have their own "VIP Clients" group, and inside an
-- org agents still have private catalogs.
ALTER TABLE tags          DROP CONSTRAINT uq_tags_agent_label;
ALTER TABLE groups        DROP CONSTRAINT uq_groups_agent_label;
ALTER TABLE sources       DROP CONSTRAINT uq_sources_agent_label;
ALTER TABLE contact_types DROP CONSTRAINT uq_contact_types_agent_label;

ALTER TABLE tags          ADD CONSTRAINT uq_tags_org_agent_label          UNIQUE (org_id, agent_id, label);
ALTER TABLE groups        ADD CONSTRAINT uq_groups_org_agent_label        UNIQUE (org_id, agent_id, label);
ALTER TABLE sources       ADD CONSTRAINT uq_sources_org_agent_label       UNIQUE (org_id, agent_id, label);
ALTER TABLE contact_types ADD CONSTRAINT uq_contact_types_org_agent_label UNIQUE (org_id, agent_id, label);

-- agents.email needs to be unique within org, not global (two orgs may have
-- the same agent email if they're separate customers).
ALTER TABLE agents DROP CONSTRAINT uq_agents_email;
ALTER TABLE agents ADD  CONSTRAINT uq_agents_org_email UNIQUE (org_id, email);

-- ── Comments ────────────────────────────────────────────────────────────────
COMMENT ON COLUMN agents.org_id        IS 'Tenant scope. Required. Every CRM query filters by this.';
COMMENT ON COLUMN contacts.org_id      IS 'Tenant scope. Composite indexes lead with org_id for performance and isolation.';
COMMENT ON COLUMN activities.org_id    IS 'Tenant scope. Inherited from owning agent at write time.';

-- ── Record migration ────────────────────────────────────────────────────────
INSERT INTO schema_migrations (version, description) VALUES
  ('0002_org_scoping', 'Multi-tenant org_id added to all per-tenant tables. Composite (org_id, ...) indexes; per-org catalog uniqueness.');

COMMIT;
