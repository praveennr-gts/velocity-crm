-- 0016_leads_extension.sql
-- Extend the leads table and add lead sub-tables to match legacy Lead module.
--
-- The existing leads table (status: new/matched/converted/dismissed) tracks the
-- Velocity CRM workflow state. This migration adds:
--   • lead_status_definitions — agent-visible lead status (Hot/Warm/Cold/Dead/etc.)
--   • lead_type_definitions   — lead source/channel (Zillow, Web, Referral, etc.)
--   • Extend leads table      — legacy columns: assigned agent, lead type/status,
--                               lead flag, referral amount, date assigned
--   • lead_activity_type_defs — 24 activity type definitions
--   • lead_activities         — full activity audit trail per lead
--   • lead_inquiries          — original inquiry submission data
--   • lead_record_associations— links a lead to specific listings/properties
--
-- Sources: CRM_Staging.dbo.Lead, LeadActivity, LeadStatus (64), LeadType (319),
--          Configuration_LeadActivity (24 global types), LeadInquiries,
--          LeadRecordAssociation, LeadsHandler.ashx.cs action inventory.

BEGIN;

-- ─── 1. lead_status_definitions ───────────────────────────────────────────────
-- Agent-facing status labels. org_id NULL = global platform default.
-- Seeded with the core canonical statuses from CRM_Staging.dbo.LeadStatus.

CREATE TABLE IF NOT EXISTS lead_status_definitions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        REFERENCES organizations(id) ON DELETE CASCADE,
  key         TEXT        NOT NULL,
  name        TEXT        NOT NULL,
  description TEXT,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  is_active   BOOLEAN     NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_lead_status_org_key UNIQUE (org_id, key)
);

CREATE INDEX IF NOT EXISTS idx_lead_status_defs_org
  ON lead_status_definitions (org_id) WHERE org_id IS NOT NULL;

-- Seed core global statuses (from LeadStatus, IdWebsite-agnostic canonical set)
INSERT INTO lead_status_definitions (org_id, key, name, description, sort_order) VALUES
  (NULL, 'new',               'New',              'Never contacted. Contact right away.',                                10),
  (NULL, 'new-verified',      'New - Verified',   'Lead received and accessed email.',                                   11),
  (NULL, 'engaged',           'Engaged',          'Contacted, not yet qualified.',                                       20),
  (NULL, 'hot',               'Hot',              'Active lead, purchase within 3 months.',                              30),
  (NULL, 'warm',              'Warm',             'Lead, purchase within 3–6 months.',                                   40),
  (NULL, 'cold',              'Cold',             'Lead, purchase in 6+ months.',                                        50),
  (NULL, 'closed',            'Closed',           'Closed lead.',                                                        60),
  (NULL, 'dead',              'Dead',             'No longer active.',                                                   70),
  (NULL, 'network',           'Network',          'Network contact.',                                                    80),
  (NULL, 'hold',              'Hold',             'On hold.',                                                            90),
  (NULL, 'attempted',         'Attempted to Contact','Attempted to contact, no response.',                              100),
  (NULL, 'bad',               'Bad',              'Invalid or bad lead.',                                               110),
  (NULL, 'bogus',             'Bogus',            'Bogus/spam lead.',                                                   120),
  (NULL, 'lost',              'Lost',             'Lost to competitor.',                                                130),
  (NULL, 'nurture',           'Nurture',          'Long-term nurture.',                                                 140),
  (NULL, 'sold',              'Sold',             'Transaction completed.',                                             150),
  (NULL, 'searching',         'Searching',        'Actively searching.',                                               160),
  (NULL, 'unqualified',       'Unqualified',      'Does not meet qualification criteria.',                             170),
  (NULL, 'unsubscribed',      'Unsubscribed',     'Opted out of communications.',                                      180),
  (NULL, 'past-client',       'Past Client',      'Previously transacted client.',                                     190),
  (NULL, 'sphere',            'Sphere',           'Sphere of influence contact.',                                      200),
  (NULL, 'woa',               'WOA',              'Working with other agents.',                                        210),
  (NULL, 'do-not-contact',    'Do Not Contact',   'Do not contact — no call list.',                                    220),
  (NULL, 'pending',           'Pending',          'Pending action.',                                                   230),
  (NULL, 'assigned',          'Assigned',         'Assigned to agent.',                                                240),
  (NULL, 'listed',            'Listed',           'Property listed.',                                                  250),
  (NULL, 'under-contract',    'Under Contract',   'Property under contract.',                                          260),
  (NULL, 'listing',           'Listing',          'Active listing opportunity.',                                       270),
  (NULL, 'pending-listing',   'Pending Listing',  'Pending listing.',                                                  280)
ON CONFLICT (org_id, key) DO NOTHING;

-- ─── 2. lead_type_definitions ─────────────────────────────────────────────────
-- Lead source/channel. Seeded with the core channels from LeadType.
-- 319 exist in legacy; we seed the platform-common ones (custom types added per org).

CREATE TABLE IF NOT EXISTS lead_type_definitions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        REFERENCES organizations(id) ON DELETE CASCADE,
  key         TEXT        NOT NULL,
  name        TEXT        NOT NULL,
  description TEXT,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  is_active   BOOLEAN     NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_lead_type_org_key UNIQUE (org_id, key)
);

-- Seed global channel types
INSERT INTO lead_type_definitions (org_id, key, name, sort_order) VALUES
  (NULL, 'none',                   'None',                      0),
  (NULL, 'web',                    'Web',                      10),
  (NULL, 'realtor-com',            'Realtor.com',              15),
  (NULL, 'zillow',                 'Zillow',                   20),
  (NULL, 'zillow-ztc',             'Zillow (ZTC)',             21),
  (NULL, 'trulia',                 'Trulia',                   25),
  (NULL, 'homes-com',              'Homes.com',                30),
  (NULL, 'streeteasy',             'StreetEasy',               35),
  (NULL, 'facebook-ads',           'Facebook Ads',             40),
  (NULL, 'google-ad',              'Google Ad',                45),
  (NULL, 'open-house-reg',         'Open House Registration',  50),
  (NULL, 'referrals',              'Referrals',                55),
  (NULL, 'referral-agent',         'Referral Agent',           56),
  (NULL, 'walk-ins',               'Walk Ins',                 60),
  (NULL, 'call-in',                'Call In',                  65),
  (NULL, 'text-in',                'Text In',                  70),
  (NULL, 'signage',                'Signage',                  75),
  (NULL, 'livechat',               'LiveChat',                 80),
  (NULL, 'contact-upload',         'Contact Upload/Added',     85),
  (NULL, 'open-house',             'Open House',               90),
  (NULL, 'newsletter',             'Newsletter',               95),
  (NULL, 'newsletter-subscriber',  'Newsletter Subscriber',    96),
  (NULL, 'display-ad',             'Display Ad',              100),
  (NULL, 'magazine',               'Magazine',                105),
  (NULL, 'marketing-event',        'Marketing Event',         110),
  (NULL, 'golf-event',             'Golf Event',              115),
  (NULL, 'my-portfolio',           'My Portfolio Users',      120),
  (NULL, 'database',               'Database',                125),
  (NULL, 'existing-client',        'Existing Client',         130),
  (NULL, 'buyer',                  'Buyer',                   135),
  (NULL, 'seller',                 'Seller',                  140),
  (NULL, 'investor',               'Investor',                145),
  (NULL, 'renter',                 'Renter',                  150),
  (NULL, 'commercial',             'Commercial',              155),
  (NULL, 'landwatch',              'Landwatch',               160),
  (NULL, 'nytimes',                'NYTimes',                 165),
  (NULL, 'others',                 'Others',                  999)
ON CONFLICT (org_id, key) DO NOTHING;

-- ─── 3. Extend leads table ────────────────────────────────────────────────────
-- Keep: id, org_id, agent_id, contact_id, name, email, phone, source,
--       message, listing, received_at, status (workflow: new/matched/converted/dismissed)
-- Add: lead_status_key — agent-visible status (Hot/Warm/Cold from lead_status_definitions)
--      lead_type_key   — source channel (Zillow/Web/Referral from lead_type_definitions)
--      assigned_agent_id — can differ from owning agent_id after reassignment
--      date_assigned     — when the lead was assigned to the current agent
--      date_last_active  — last meaningful activity date
--      lead_flag         — legacy LeadFlag (text: custom flag/note from routing)
--      referral_amount   — legacy Referral (decimal: referral fee percentage/amount)
--      website_id        — legacy IdWebsite for multi-tenant context

ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS lead_status_key    TEXT,
  ADD COLUMN IF NOT EXISTS lead_type_key      TEXT,
  ADD COLUMN IF NOT EXISTS assigned_agent_id  UUID REFERENCES agents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS date_assigned      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS date_last_active   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lead_flag          TEXT,
  ADD COLUMN IF NOT EXISTS referral_amount    NUMERIC(10, 4),
  ADD COLUMN IF NOT EXISTS website_id         TEXT;

CREATE INDEX IF NOT EXISTS idx_leads_lead_status
  ON leads (org_id, lead_status_key) WHERE lead_status_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_lead_type
  ON leads (org_id, lead_type_key) WHERE lead_type_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_assigned_agent
  ON leads (assigned_agent_id) WHERE assigned_agent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_date_last_active
  ON leads (org_id, date_last_active DESC NULLS LAST) WHERE date_last_active IS NOT NULL;

-- ─── 4. lead_activity_type_definitions ───────────────────────────────────────
-- 24 global activity types from Configuration_LeadActivity (IdWebsite=0).

CREATE TABLE IF NOT EXISTS lead_activity_type_definitions (
  id           UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  code         INTEGER UNIQUE NOT NULL,  -- legacy ActivityType int preserved
  name         TEXT    NOT NULL,
  description  TEXT,
  is_log_type  BOOLEAN NOT NULL DEFAULT true,   -- can be manually logged by agent
  sort_order   INTEGER NOT NULL DEFAULT 0,
  is_active    BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO lead_activity_type_definitions (code, name, is_log_type, sort_order) VALUES
  (1,    'Lead Assigned',                    false, 10),
  (10,   'Email Sent',                       true,  20),
  (20,   'Called',                           true,  30),
  (23,   'SMS',                              true,  40),
  (27,   'Appointment',                      true,  50),
  (30,   'Note Added',                       true,  60),
  (40,   'Status Changed',                   false, 70),
  (1000, 'Lead Entered',                     false, 80),
  (1010, 'Lead Updated',                     false, 90),
  (1020, 'Mass Email Sent',                  false,100),
  (1023, 'SMS Reply',                        false,110),
  (1030, 'Automated Email Sent',             false,120),
  (1100, 'Lead Routing Started',             false,130),
  (1110, 'Lead Routing Completed',           false,140),
  (1115, 'Lead Routing Completed - Acknowledged', false,145),
  (1120, 'Lead Routing Processing',          false,150),
  (1130, 'Lead Routing Canceled',            false,160),
  (1140, 'Lead Compliance',                  false,170),
  (1150, 'Request Update to Agent',          true, 180),
  (1160, 'Listing Alert Email Sent',         false,190),
  (1170, 'Request Update Reply',             true, 200),
  (3071, 'Note Card Sent',                   true, 210),
  (3072, 'Appointment Set',                  true, 220),
  (3073, 'Meeting Held',                     true, 230)
ON CONFLICT (code) DO NOTHING;

-- ─── 5. lead_activities ───────────────────────────────────────────────────────
-- Full activity audit trail. Mirrors CRM_Staging.dbo.LeadActivity.
-- Complements the existing `activities` table (Call/Tour/Meeting/Email/Text)
-- which is for calendar/CRM-logged events; lead_activities is the system audit log.

CREATE TABLE IF NOT EXISTS lead_activities (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id             UUID        NOT NULL REFERENCES leads(id)         ON DELETE CASCADE,
  contact_id          UUID        REFERENCES contacts(id)               ON DELETE SET NULL,
  activity_type_code  INTEGER     NOT NULL,  -- FK to lead_activity_type_definitions.code
  agent_id            UUID        REFERENCES agents(id)                 ON DELETE SET NULL,
  record_id           TEXT,        -- related record (email id, listing id, campaign id, etc.)
  campaign_email_id   INTEGER,     -- legacy IdCampaignEmail
  comments            TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_lead_activity_type
    FOREIGN KEY (activity_type_code) REFERENCES lead_activity_type_definitions(code)
);

CREATE INDEX IF NOT EXISTS idx_lead_activities_lead
  ON lead_activities (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lead_activities_contact
  ON lead_activities (contact_id, created_at DESC) WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_activities_agent
  ON lead_activities (agent_id) WHERE agent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_activities_type
  ON lead_activities (org_id, activity_type_code);
-- BRIN for fast time-range scans on append-mostly audit data
CREATE INDEX IF NOT EXISTS idx_lead_activities_created_brin
  ON lead_activities USING BRIN (created_at);

-- ─── 6. lead_inquiries ────────────────────────────────────────────────────────
-- Original inquiry submission captured when a lead enters the system.
-- Mirrors CRM_Staging.dbo.LeadInquiries. Linked to the lead record.

CREATE TABLE IF NOT EXISTS lead_inquiries (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id     UUID        NOT NULL REFERENCES leads(id)         ON DELETE CASCADE,
  email       TEXT,
  title       TEXT,
  comments    TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_inquiries_lead
  ON lead_inquiries (lead_id);

-- ─── 7. lead_record_associations ──────────────────────────────────────────────
-- Links a lead to one or more listings/properties the contact inquired about.
-- Mirrors CRM_Staging.dbo.LeadRecordAssociation (3.1M rows).

CREATE TABLE IF NOT EXISTS lead_record_associations (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id         UUID        NOT NULL REFERENCES leads(id)         ON DELETE CASCADE,
  record_id       TEXT        NOT NULL,   -- external listing/property ID
  record_type     INTEGER,                -- channel code (legacy IdChannel/RecordType)
  channel         TEXT,                   -- 'broker-website' | 'agent-website' | 'property-website'
  message         TEXT,                   -- buyer's inquiry message for this listing
  title           TEXT,                   -- property title / address
  property_type   TEXT,                   -- Residential, Commercial, etc.
  address1        TEXT,
  address2        TEXT,
  city            TEXT,
  state           TEXT,
  zip             TEXT,
  country         TEXT,
  id_mls          TEXT,                   -- MLS listing ID
  listing_price   NUMERIC(14, 2),
  bedrooms        TEXT,
  bathrooms       TEXT,
  appointment_type TEXT,                  -- showing type requested
  entry_type      INTEGER,                -- legacy IdEntryType
  referrer_url    TEXT,
  campaign_email_id INTEGER,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_record_assoc_lead
  ON lead_record_associations (lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_record_assoc_record
  ON lead_record_associations (org_id, record_id);
CREATE INDEX IF NOT EXISTS idx_lead_record_assoc_mls
  ON lead_record_associations (id_mls) WHERE id_mls IS NOT NULL;

-- ─── Migration record ─────────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0016_leads_extension',
  now(),
  'Leads: lead_status_definitions (29 seeded), lead_type_definitions (37 seeded), extend leads table, lead_activity_type_defs (24 seeded), lead_activities, lead_inquiries, lead_record_associations'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
