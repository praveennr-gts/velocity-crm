-- 0018_tags_sharing_routing.sql
-- Fills the five HIGH-priority gaps identified vs the legacy schema:
--
--   1. tag_definitions + contact_tags      — proper tag catalog & bridge
--                                            (replaces denormalized tag_labels[])
--   2. contact_shared_agents               — secondary agent ownership
--                                            (mirrors ContactSecondaryOwners, 218K rows)
--   3. contact_channels                    — source website per contact
--                                            (mirrors ContactChannel, 205K rows)
--   4. contact_family_members              — lightweight pre-contact family records
--                                            with conversion FK
--   5. lead_routing_config                 — per-org lead routing rules
--      lead_routing_floor_duty             — scheduled floor duty blocks
--
-- Plus two consistency fixes on existing tables:
--   • lead_activities.reply_to_activity_id — self-FK linking request → reply
--                                            (replaces RequestLeadUpdateActivityLog)
--   • lead_referral_statuses               — seed 7 statuses; add FK on lead_referrals
--
-- Sources: CRM_Staging.dbo.Configuration_Tags, ContactTag, ContactSecondaryOwners,
--          ContactChannel, ContactFamilyMembers, Configuration_LeadRouting,
--          Configuration_LeadRouting_FloorDuty, LeadRoutingType,
--          RequestLeadUpdateActivityLog, Lead_ReferralStatuses.

BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. TAG DEFINITIONS + CONTACT_TAGS
-- ─────────────────────────────────────────────────────────────────────────────

-- 1a. tag_definitions ─────────────────────────────────────────────────────────
-- Global catalog of tags. org_id NULL = platform-predefined (IsPredefined=1 in
-- legacy). Non-null = org-specific user-created tag.
--
-- is_predefined  → legacy Configuration_Tags.IsPredefined (system-managed drip tags)
-- is_company_tag → legacy IsCompany (tag appears on company/org contacts only)
-- is_restricted  → legacy IsRestricted (not all agents can apply it)
-- is_role_tag    → legacy IsRoleTag (auto-applied by system based on role/status)

CREATE TABLE IF NOT EXISTS tag_definitions (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID        REFERENCES organizations(id) ON DELETE CASCADE,
  key             TEXT        NOT NULL,
  name            TEXT        NOT NULL,
  is_predefined   BOOLEAN     NOT NULL DEFAULT false,
  is_company_tag  BOOLEAN     NOT NULL DEFAULT false,
  is_restricted   BOOLEAN     NOT NULL DEFAULT false,
  is_role_tag     BOOLEAN     NOT NULL DEFAULT false,
  is_active       BOOLEAN     NOT NULL DEFAULT true,
  sort_order      INTEGER     NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_tag_definitions_org_key UNIQUE (org_id, key)
);

CREATE INDEX IF NOT EXISTS idx_tag_definitions_org
  ON tag_definitions (org_id) WHERE org_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tag_definitions_predefined
  ON tag_definitions (is_predefined) WHERE is_predefined = true;
CREATE INDEX IF NOT EXISTS idx_tag_definitions_role
  ON tag_definitions (is_role_tag) WHERE is_role_tag = true;

CREATE TRIGGER tag_definitions_set_updated_at
  BEFORE UPDATE ON tag_definitions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Seed the 4 platform-wide role tags (IsRoleTag=1 in legacy — auto-applied by system)
INSERT INTO tag_definitions (org_id, key, name, is_role_tag, is_predefined, sort_order)
  SELECT NULL, key, name, true, false, rownum
  FROM (VALUES
    (1, 'high-net-worth',       'High Net Worth'),
    (2, 'assigned',             'Assigned'),
    (3, 'listing-opportunity',  'Listing Opportunity'),
    (4, 'rental',               'Rental')
  ) AS t(rownum, key, name)
ON CONFLICT (org_id, key) DO NOTHING;

-- 1b. contact_tags ────────────────────────────────────────────────────────────
-- Many-to-many bridge: contact ↔ tag_definitions.
-- Sits alongside the existing denormalized tag_labels[] TEXT array; both coexist
-- during the transition period. is_active mirrors legacy ContactTag.Active.

CREATE TABLE IF NOT EXISTS contact_tags (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id          UUID        NOT NULL REFERENCES contacts(id)       ON DELETE CASCADE,
  tag_id              UUID        NOT NULL REFERENCES tag_definitions(id) ON DELETE CASCADE,
  is_active           BOOLEAN     NOT NULL DEFAULT true,
  assigned_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  assigned_by_agent_id UUID       REFERENCES agents(id) ON DELETE SET NULL,
  CONSTRAINT uq_contact_tags UNIQUE (contact_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_contact_tags_contact
  ON contact_tags (contact_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_contact_tags_tag
  ON contact_tags (tag_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_contact_tags_org
  ON contact_tags (org_id, tag_id) WHERE is_active = true;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. CONTACT_SHARED_AGENTS  (secondary ownership)
-- ─────────────────────────────────────────────────────────────────────────────
-- A contact can be owned/shared with multiple agents beyond the primary agent_id.
-- Mirrors ContactSecondaryOwners (218K rows) and Contact_Users (1.8K rows).
--
-- assignment_type values seen in legacy: 'city-realty', 'clearing-center', etc.
-- In Velocity this will be free-text describing the sharing reason/role.

CREATE TABLE IF NOT EXISTS contact_shared_agents (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id      UUID        NOT NULL REFERENCES contacts(id)      ON DELETE CASCADE,
  agent_id        UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  assignment_type TEXT,                   -- e.g. 'secondary-owner', 'city-realty', 'team'
  date_assigned   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_contact_shared_agent UNIQUE (contact_id, agent_id)
);

CREATE INDEX IF NOT EXISTS idx_contact_shared_agents_contact
  ON contact_shared_agents (contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_shared_agents_agent
  ON contact_shared_agents (agent_id);
CREATE INDEX IF NOT EXISTS idx_contact_shared_agents_org
  ON contact_shared_agents (org_id, agent_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. CONTACT_CHANNELS  (source website tracking)
-- ─────────────────────────────────────────────────────────────────────────────
-- Records which website/channel each contact was sourced from.
-- Mirrors ContactChannel (205K rows). Legacy IdChannel: 1=Broker, 2=Agent, 3=Property.
-- In Velocity we use a text channel_type for readability and flexibility.

CREATE TABLE IF NOT EXISTS contact_channels (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id      UUID        NOT NULL REFERENCES contacts(id)      ON DELETE CASCADE,
  channel_type    TEXT        NOT NULL DEFAULT 'broker-website',
                                        -- 'broker-website' | 'agent-website' | 'property-website' | 'other'
  website_id      TEXT,                 -- external website/org identifier (legacy IdWebsite as text)
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_contact_channel UNIQUE (contact_id, channel_type, website_id)
);

CREATE INDEX IF NOT EXISTS idx_contact_channels_contact
  ON contact_channels (contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_channels_org_type
  ON contact_channels (org_id, channel_type);

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. CONTACT_FAMILY_MEMBERS
-- ─────────────────────────────────────────────────────────────────────────────
-- Lightweight pre-contact family member records stored against a contact.
-- Not a full contact row — just enough info to track a spouse/child/parent.
-- converted_contact_id is set when the family member is promoted to a full
-- contact record (mirrors legacy ContactFamilyMembers.IdContactConverted).

CREATE TABLE IF NOT EXISTS contact_family_members (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id            UUID        NOT NULL REFERENCES contacts(id)      ON DELETE CASCADE,
  relationship_type_id  UUID        NOT NULL REFERENCES contact_relationship_types(id),
  first_name            TEXT,
  last_name             TEXT,
  email                 TEXT,
  birthday              DATE,
  notes                 TEXT,
  converted_contact_id  UUID        REFERENCES contacts(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_family_members_contact
  ON contact_family_members (contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_family_members_converted
  ON contact_family_members (converted_contact_id) WHERE converted_contact_id IS NOT NULL;

CREATE TRIGGER contact_family_members_set_updated_at
  BEFORE UPDATE ON contact_family_members
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. LEAD ROUTING
-- ─────────────────────────────────────────────────────────────────────────────

-- 5a. lead_routing_modes ──────────────────────────────────────────────────────
-- Seed-only lookup. Mirrors CRM_Staging.dbo.LeadRoutingType (4 rows).

CREATE TABLE IF NOT EXISTS lead_routing_modes (
  code        SMALLINT PRIMARY KEY,
  name        TEXT     NOT NULL,
  description TEXT
);

INSERT INTO lead_routing_modes (code, name, description) VALUES
  (0, 'Round Robin',              'Rotate lead through a list of agents'),
  (1, 'Team Round Robin',         'Rotate lead through a list of agent teams'),
  (2, 'Round Robin - Floor Duty', 'Rotate through agents defined by a floor duty schedule'),
  (3, 'Custom Routing',           'Custom routing rules')
ON CONFLICT (code) DO NOTHING;

-- 5b. lead_routing_config ─────────────────────────────────────────────────────
-- One active config per org. Mirrors Configuration_LeadRouting.
-- agent_ids replaces the legacy comma-separated RoutingAgentList varchar(MAX).
-- additional_lists replaces AdditionalRoutingAgentList 1-10 (JSONB array of arrays).

CREATE TABLE IF NOT EXISTS lead_routing_config (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                UUID        NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  is_active             BOOLEAN     NOT NULL DEFAULT false,
  routing_mode          SMALLINT    NOT NULL DEFAULT 0
                          REFERENCES lead_routing_modes(code),
  agent_ids             TEXT[]      NOT NULL DEFAULT '{}',
  processing_agent_ids  TEXT[]      NOT NULL DEFAULT '{}',
  additional_lists      JSONB       NOT NULL DEFAULT '[]',
  interval_seconds      INTEGER,
  modified_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_routing_config_org
  ON lead_routing_config (org_id);

CREATE TRIGGER lead_routing_config_set_updated_at
  BEFORE UPDATE ON lead_routing_config
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5c. lead_routing_floor_duty ─────────────────────────────────────────────────
-- Scheduled time blocks where specific agents take incoming leads.
-- Mirrors Configuration_LeadRouting_FloorDuty.
-- freeze_routing → stop all incoming routing during this block.
-- token          → unique identifier for the floor duty entry (legacy FloorDutyToken).

CREATE TABLE IF NOT EXISTS lead_routing_floor_duty (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_ids       TEXT[]      NOT NULL DEFAULT '{}',
  start_at        TIMESTAMPTZ NOT NULL,
  end_at          TIMESTAMPTZ NOT NULL,
  freeze_routing  BOOLEAN     NOT NULL DEFAULT false,
  is_applied      BOOLEAN     NOT NULL DEFAULT false,
  description     TEXT,
  token           TEXT        UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_floor_duty_dates CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_lead_routing_floor_duty_org
  ON lead_routing_floor_duty (org_id, start_at, end_at);
CREATE INDEX IF NOT EXISTS idx_lead_routing_floor_duty_active
  ON lead_routing_floor_duty (org_id, start_at, end_at)
  WHERE is_applied = false AND freeze_routing = false;

CREATE TRIGGER lead_routing_floor_duty_set_updated_at
  BEFORE UPDATE ON lead_routing_floor_duty
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. EXTEND lead_activities  (request → reply link)
-- ─────────────────────────────────────────────────────────────────────────────
-- Adds a self-referencing FK so a "Reply to Update Request" activity (type 1170)
-- can point back to the original "Request Update" activity (type 1150).
-- Replaces the separate RequestLeadUpdateActivityLog table (221 rows in legacy).

ALTER TABLE lead_activities
  ADD COLUMN IF NOT EXISTS reply_to_activity_id UUID
    REFERENCES lead_activities(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_lead_activities_reply_to
  ON lead_activities (reply_to_activity_id) WHERE reply_to_activity_id IS NOT NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. LEAD_REFERRAL_STATUSES + extend lead_referrals
-- ─────────────────────────────────────────────────────────────────────────────

-- 7a. lead_referral_statuses ──────────────────────────────────────────────────
-- 7 statuses from CRM_Staging.dbo.Lead_ReferralStatuses.

CREATE TABLE IF NOT EXISTS lead_referral_statuses (
  id          UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  key         TEXT    UNIQUE NOT NULL,
  name        TEXT    NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO lead_referral_statuses (key, name, sort_order) VALUES
  ('open',     'Open',     10),
  ('pending',  'Pending',  20),
  ('on-hold',  'On Hold',  30),
  ('listed',   'Listed',   40),
  ('leased',   'Leased',   50),
  ('closed',   'Closed',   60),
  ('dead',     'Dead',     70)
ON CONFLICT (key) DO NOTHING;

-- 7b. Extend lead_referrals with a proper FK to referral statuses ─────────────
-- Keep the existing free-text status column for backward compat;
-- add a typed FK column alongside it.

ALTER TABLE lead_referrals
  ADD COLUMN IF NOT EXISTS referral_status_id UUID
    REFERENCES lead_referral_statuses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_lead_referrals_status
  ON lead_referrals (referral_status_id) WHERE referral_status_id IS NOT NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- Migration record
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0018_tags_sharing_routing',
  now(),
  'tag_definitions + contact_tags bridge, contact_shared_agents, contact_channels, contact_family_members, lead_routing_config + floor_duty (seeded 4 modes), lead_activities.reply_to_activity_id, lead_referral_statuses (7 seeded) + FK on lead_referrals'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
