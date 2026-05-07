-- ============================================================================
-- Velocity CRM — 0001_init
-- Initial schema for an enterprise multi-tenant real-estate CRM.
--
-- Targets PostgreSQL 16+. Plain DDL only — no Supabase, RLS, or vendor
-- extensions. Portable to AWS RDS / Aurora Postgres without modification.
--
-- Structure:
--   • schema_migrations          ← version tracking
--   • agents                     ← CRM users (identity owned by host platform)
--   • tags / groups / sources / contact_types  ← per-agent catalogs
--   • contacts + people          ← contact records, with multi-person support
--   • activities                 ← calls, tours, meetings, email, text events
--   • attachments                ← file metadata pointing to object storage
--   • leads                      ← inbound web/form leads pre-conversion
--   • sync_state                 ← per-agent provider sync cursors
--
-- Subsequent migrations:
--   0002_org_scoping            ← multi-tenant org_id added to every table
--   0003_soft_deletes_and_audit ← deleted_at + audit_events
-- ============================================================================

BEGIN;

-- ── Extensions ─────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pgcrypto;  -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- trigram indexes for ILIKE search

-- ── Migration tracking ────────────────────────────────────────────────────
-- Every applied migration records itself here. Idempotent: re-running a
-- migration is a no-op if the version already exists.
CREATE TABLE schema_migrations (
  version     TEXT PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  description TEXT NOT NULL
);
COMMENT ON TABLE schema_migrations IS
  'Records every migration applied to this database. Forward-only history.';

-- ── Shared utility: updated_at trigger ─────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
COMMENT ON FUNCTION set_updated_at() IS
  'Sets NEW.updated_at = now() on row update. Attach via BEFORE UPDATE trigger.';

-- ============================================================================
-- AGENTS (CRM users)
-- ============================================================================
-- Identity is owned by the host platform; we store only what we need to scope
-- CRM data to a user. The host platform's user id is mirrored as `external_id`.
CREATE TABLE agents (
  id           UUID  PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id  TEXT  UNIQUE,           -- host-platform user id
  email        TEXT,                   -- normalized via lower() in indexes/queries
  name         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_agents_email UNIQUE (email)
);
CREATE INDEX agents_email_lower_idx ON agents (lower(email));

CREATE TRIGGER agents_set_updated_at
  BEFORE UPDATE ON agents
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  agents IS 'CRM users. Identity is delegated to the host platform; external_id mirrors the platform user id.';
COMMENT ON COLUMN agents.external_id IS 'Stable identifier from the host platform (typically the JWT sub claim).';
COMMENT ON COLUMN agents.email IS 'Primary email. Normalized via lower() in queries; not enforced citext at this layer.';

-- ============================================================================
-- PER-AGENT CATALOGS
-- ============================================================================
-- Tags, groups, sources, and contact_types are user-managed lists scoped to
-- the agent. Contacts reference them by label (denormalized array) for read
-- performance; the catalog tables exist so the agent can rename/manage them.

CREATE TABLE tags (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id  UUID NOT NULL,
  label     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_tags_agent     FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
  CONSTRAINT uq_tags_agent_label UNIQUE (agent_id, label)
);
CREATE INDEX tags_agent_idx ON tags (agent_id);
COMMENT ON TABLE tags IS 'Per-agent freeform labels applied to contacts.';

CREATE TABLE groups (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id  UUID NOT NULL,
  label     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_groups_agent     FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
  CONSTRAINT uq_groups_agent_label UNIQUE (agent_id, label)
);
CREATE INDEX groups_agent_idx ON groups (agent_id);
COMMENT ON TABLE groups IS 'Per-agent contact-grouping buckets (e.g. "VIP Clients", "Spring Sellers").';

CREATE TABLE sources (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id  UUID NOT NULL,
  label     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_sources_agent     FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
  CONSTRAINT uq_sources_agent_label UNIQUE (agent_id, label)
);
CREATE INDEX sources_agent_idx ON sources (agent_id);
COMMENT ON TABLE sources IS 'Per-agent lead-source labels (e.g. "Zillow", "Referral", "Open House").';

CREATE TABLE contact_types (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id  UUID NOT NULL,
  label     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_contact_types_agent     FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
  CONSTRAINT uq_contact_types_agent_label UNIQUE (agent_id, label)
);
CREATE INDEX contact_types_agent_idx ON contact_types (agent_id);
COMMENT ON TABLE contact_types IS 'Per-agent contact-type labels (e.g. "Buyer", "Seller", "Renter", "Landlord").';

-- ============================================================================
-- CONTACTS
-- ============================================================================
-- A contact may be a single person OR a household/company with sub-people
-- (`display_as = company`). Contacts are owned by exactly one agent; ownership
-- is enforced at the application layer for v1.
CREATE TABLE contacts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id      UUID NOT NULL,
  display_as    TEXT NOT NULL DEFAULT 'person',
  name          TEXT NOT NULL,
  email         TEXT,
  phone1        TEXT,
  phone1_type   TEXT,
  phone2        TEXT,
  phone2_type   TEXT,
  status        TEXT NOT NULL DEFAULT 'New',
  source        TEXT,
  score         INTEGER NOT NULL DEFAULT 50,
  notes         TEXT,
  added_date    DATE,
  last_contact  DATE,
  address       TEXT,
  city          TEXT,
  state         TEXT,
  zip           TEXT,
  country       TEXT,
  company       TEXT,
  title         TEXT,
  birthday      DATE,
  -- Denormalized arrays mirror the in-memory shape and are GIN-indexable.
  types         TEXT[] NOT NULL DEFAULT '{}',
  tag_labels    TEXT[] NOT NULL DEFAULT '{}',
  group_labels  TEXT[] NOT NULL DEFAULT '{}',
  -- Provider sync (Google People / Microsoft Graph)
  sync_id       TEXT,
  resource_name TEXT,
  sync_source   JSONB,
  -- Generated full-text search column. Computed on write, not query.
  search_tsv    tsvector GENERATED ALWAYS AS (
    to_tsvector('english',
      coalesce(name,'')        || ' ' ||
      coalesce(email,'')       || ' ' ||
      coalesce(company,'')     || ' ' ||
      coalesce(notes,'')       || ' ' ||
      coalesce(city,'')        || ' ' ||
      coalesce(state,'')
    )
  ) STORED,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_contacts_agent       FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
  CONSTRAINT ck_contacts_display_as  CHECK (display_as IN ('person','company')),
  CONSTRAINT ck_contacts_status      CHECK (status IN ('New','Hot','Warm','Cold','General','Closed','Inactive')),
  CONSTRAINT ck_contacts_score_range CHECK (score BETWEEN 0 AND 100)
);

CREATE INDEX contacts_agent_idx           ON contacts (agent_id);
CREATE INDEX contacts_email_lower_idx     ON contacts (agent_id, lower(email));
CREATE INDEX contacts_resource_name_idx   ON contacts (resource_name) WHERE resource_name IS NOT NULL;
CREATE INDEX contacts_sync_id_idx         ON contacts (sync_id) WHERE sync_id IS NOT NULL;
CREATE INDEX contacts_search_tsv_idx      ON contacts USING GIN (search_tsv);
CREATE INDEX contacts_name_trgm_idx       ON contacts USING GIN (name gin_trgm_ops);
CREATE INDEX contacts_tags_idx            ON contacts USING GIN (tag_labels);
CREATE INDEX contacts_groups_idx          ON contacts USING GIN (group_labels);
CREATE INDEX contacts_types_idx           ON contacts USING GIN (types);
CREATE INDEX contacts_status_idx          ON contacts (agent_id, status);
CREATE INDEX contacts_last_contact_idx    ON contacts (agent_id, last_contact DESC NULLS LAST);

CREATE TRIGGER contacts_set_updated_at
  BEFORE UPDATE ON contacts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  contacts IS 'CRM contacts. Owned by exactly one agent. Multi-person households use display_as=company plus rows in `people`.';
COMMENT ON COLUMN contacts.display_as IS 'person = single contact; company = household/org with rows in people table.';
COMMENT ON COLUMN contacts.status     IS 'Lifecycle: New, Hot, Warm, Cold, General, Closed, Inactive.';
COMMENT ON COLUMN contacts.score      IS 'Engagement score 0-100. Computed by application logic.';
COMMENT ON COLUMN contacts.types      IS 'Multi-select contact roles (Buyer, Seller, Renter, Landlord, etc.).';
COMMENT ON COLUMN contacts.search_tsv IS 'Generated tsvector for full-text search. Indexed via contacts_search_tsv_idx.';
COMMENT ON COLUMN contacts.sync_source IS 'Raw provider record snapshot (last seen) for debugging and re-sync.';

-- ============================================================================
-- PEOPLE (sub-contacts inside a household/company contact)
-- ============================================================================
CREATE TABLE people (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id    UUID NOT NULL,
  role          TEXT,
  name          TEXT,
  email         TEXT,
  phone1        TEXT,
  phone1_type   TEXT,
  phone2        TEXT,
  phone2_type   TEXT,
  company       TEXT,
  title         TEXT,
  birthday      DATE,
  address       TEXT,
  city          TEXT,
  state         TEXT,
  zip           TEXT,
  country       TEXT,
  website       TEXT,
  resource_name TEXT,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_people_contact FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE,
  CONSTRAINT ck_people_role    CHECK (role IS NULL OR role IN ('Primary','Spouse','Family Member','Friend','Other'))
);
CREATE INDEX people_contact_idx       ON people (contact_id);
CREATE INDEX people_resource_name_idx ON people (resource_name) WHERE resource_name IS NOT NULL;
CREATE INDEX people_email_lower_idx   ON people (lower(email)) WHERE email IS NOT NULL;

CREATE TRIGGER people_set_updated_at
  BEFORE UPDATE ON people
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- One Primary per contact (a contact can have at most one role='Primary').
CREATE UNIQUE INDEX people_one_primary_per_contact
  ON people (contact_id)
  WHERE role = 'Primary';

COMMENT ON TABLE  people IS 'Sub-contacts under a household/company-style contact. Cascades when parent contact is deleted.';
COMMENT ON COLUMN people.role IS 'Primary | Spouse | Family Member | Friend | Other. At most one Primary per contact.';

-- ============================================================================
-- ACTIVITIES (calls, tours, meetings, email, text)
-- ============================================================================
-- One row per CRM-logged activity OR per pulled external calendar event.
-- `source` distinguishes origin; `external_id` ties to the provider's id.
-- Tasks are intentionally NOT in scope for v1 (frontend coverage incomplete).
CREATE TABLE activities (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id        UUID NOT NULL,
  contact_id      UUID,           -- NULL = orphan (Google event, no contact match)
  person_id       UUID,           -- optional sub-person target
  type            TEXT NOT NULL,
  subtype         TEXT,           -- free text: Scheduled, Connected, Voicemail, etc.
  status          TEXT NOT NULL DEFAULT 'planned',
  d               DATE NOT NULL,
  dt              TIMESTAMPTZ,
  duration_minutes INTEGER,
  subject         TEXT,
  message         TEXT,
  location        TEXT,
  invitees        JSONB,          -- [{email, name, source}]
  source          TEXT NOT NULL DEFAULT 'crm',
  external_id     TEXT,
  external_etag   TEXT,
  last_synced_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_activities_agent   FOREIGN KEY (agent_id)   REFERENCES agents(id)   ON DELETE CASCADE,
  CONSTRAINT fk_activities_contact FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE,
  CONSTRAINT fk_activities_person  FOREIGN KEY (person_id)  REFERENCES people(id)   ON DELETE SET NULL,
  CONSTRAINT ck_activities_type    CHECK (type   IN ('Call','Tour','Meeting','Email','Text')),
  CONSTRAINT ck_activities_status  CHECK (status IN ('planned','completed','cancelled')),
  CONSTRAINT ck_activities_source  CHECK (source IN ('crm','google','outlook')),
  CONSTRAINT ck_activities_duration CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 0 AND 1440)
);

CREATE INDEX activities_agent_d_idx      ON activities (agent_id, d DESC);
CREATE INDEX activities_contact_d_idx    ON activities (contact_id, d DESC) WHERE contact_id IS NOT NULL;
CREATE INDEX activities_person_idx       ON activities (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX activities_external_id_idx  ON activities (source, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX activities_planned_idx      ON activities (agent_id, dt) WHERE status = 'planned';
-- BRIN is tiny and fast for append-mostly time-series scans (e.g. "last 90 days of activity").
CREATE INDEX activities_dt_brin_idx      ON activities USING BRIN (dt);

CREATE TRIGGER activities_set_updated_at
  BEFORE UPDATE ON activities
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  activities IS 'All scheduled and logged events (calls, tours, meetings, email, text). Orphans (contact_id IS NULL) are external events with no CRM contact match.';
COMMENT ON COLUMN activities.type     IS 'Call | Tour | Meeting | Email | Text. Tasks NOT in scope for v1.';
COMMENT ON COLUMN activities.status   IS 'planned (upcoming) | completed | cancelled.';
COMMENT ON COLUMN activities.source   IS 'crm = logged in CRM; google/outlook = pulled from external calendar.';
COMMENT ON COLUMN activities.external_id IS 'Provider event id (Google Calendar, Microsoft Graph). Unique per source per provider account.';
COMMENT ON COLUMN activities.invitees IS 'JSONB array of guests: [{email,name,source}]. Populated for meetings/tours.';
COMMENT ON INDEX activities_dt_brin_idx IS 'BRIN index on dt for fast time-range scans on append-mostly data. Future migration may convert this table to RANGE-partitioned by dt at scale.';

-- ============================================================================
-- ATTACHMENTS (file metadata; bytes live in object storage)
-- ============================================================================
CREATE TABLE attachments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id     UUID NOT NULL,
  activity_id  UUID,
  contact_id   UUID,
  filename     TEXT NOT NULL,
  mime_type    TEXT,
  size_bytes   BIGINT,
  storage_key  TEXT NOT NULL,    -- S3/Supabase Storage key
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_attachments_agent    FOREIGN KEY (agent_id)    REFERENCES agents(id)     ON DELETE CASCADE,
  CONSTRAINT fk_attachments_activity FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE,
  CONSTRAINT fk_attachments_contact  FOREIGN KEY (contact_id)  REFERENCES contacts(id)   ON DELETE CASCADE,
  CONSTRAINT ck_attachments_size     CHECK (size_bytes IS NULL OR size_bytes >= 0),
  CONSTRAINT ck_attachments_parent   CHECK (activity_id IS NOT NULL OR contact_id IS NOT NULL)
);
CREATE INDEX attachments_agent_idx    ON attachments (agent_id);
CREATE INDEX attachments_activity_idx ON attachments (activity_id) WHERE activity_id IS NOT NULL;
CREATE INDEX attachments_contact_idx  ON attachments (contact_id)  WHERE contact_id  IS NOT NULL;
COMMENT ON TABLE  attachments IS 'File metadata. Bytes live in object storage (S3 / Supabase Storage), referenced by storage_key.';
COMMENT ON COLUMN attachments.storage_key IS 'Opaque key resolvable to a file in the configured object store.';

-- ============================================================================
-- LEADS (inbound web/form leads, pre-conversion)
-- ============================================================================
CREATE TABLE leads (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id    UUID NOT NULL,
  contact_id  UUID,             -- set when matched/converted
  name        TEXT,
  email       TEXT,
  phone       TEXT,
  source      TEXT,             -- "Broker Website" | "Agent Website" | "Property Website"
  message     TEXT,
  listing     TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status      TEXT NOT NULL DEFAULT 'new',
  CONSTRAINT fk_leads_agent   FOREIGN KEY (agent_id)   REFERENCES agents(id)   ON DELETE CASCADE,
  CONSTRAINT fk_leads_contact FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
  CONSTRAINT ck_leads_status  CHECK (status IN ('new','matched','converted','dismissed'))
);
CREATE INDEX leads_agent_received_idx ON leads (agent_id, received_at DESC);
CREATE INDEX leads_email_lower_idx    ON leads (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX leads_status_idx         ON leads (agent_id, status);
COMMENT ON TABLE leads IS 'Inbound web/form leads before matching to a contact.';

-- ============================================================================
-- SYNC_STATE (per-agent provider sync cursors)
-- ============================================================================
CREATE TABLE sync_state (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id        UUID NOT NULL,
  provider        TEXT NOT NULL,
  resource        TEXT NOT NULL,
  cursor_token    TEXT,
  last_pulled_at  TIMESTAMPTZ,
  last_pushed_at  TIMESTAMPTZ,
  CONSTRAINT fk_sync_state_agent      FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
  CONSTRAINT uq_sync_state_agent_pr_res UNIQUE (agent_id, provider, resource),
  CONSTRAINT ck_sync_state_provider   CHECK (provider IN ('google','outlook')),
  CONSTRAINT ck_sync_state_resource   CHECK (resource IN ('contacts','calendar','gmail'))
);
CREATE INDEX sync_state_agent_idx ON sync_state (agent_id);
COMMENT ON TABLE  sync_state IS 'Cursor / token state for resumable per-agent provider syncs.';
COMMENT ON COLUMN sync_state.cursor_token IS 'Opaque next-page or sync token returned by the provider; supplied verbatim on the next pull.';

-- ============================================================================
-- Done. Record this migration.
-- ============================================================================
INSERT INTO schema_migrations (version, description) VALUES
  ('0001_init', 'Initial enterprise schema: agents, catalogs, contacts/people, activities, attachments, leads, sync_state.');

COMMIT;
