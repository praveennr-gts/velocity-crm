-- 0026_listing_tables_and_es_config.sql
-- Two concerns in one migration:
--
-- A) ES configuration on organizations
--    Stores the Elasticsearch URL and listings alias per org so the
--    .NET ListingsSearchService can resolve the correct index without
--    hitting the legacy SQL Server at runtime.
--
-- B) CRM listing data tables
--    PostgreSQL tables for CRM-owned listing data (notes, showings,
--    expenses, showing instructions). MLS listing data stays in ES —
--    these tables hold only the CRM annotations on top of ES records.

BEGIN;

-- ── A: ES config on organizations ────────────────────────────────────────────

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS es_url             TEXT,   -- e.g. http://aws-smes-affinity-prod.gabriels.net
  ADD COLUMN IF NOT EXISTS es_listings_alias  TEXT,   -- e.g. listings-website-christies-170-*
  ADD COLUMN IF NOT EXISTS es_offline_alias   TEXT;   -- e.g. offline-listings

COMMENT ON COLUMN public.organizations.es_url            IS 'Elasticsearch host URL for this org. From legacy Configuration_ElasticSearch.Uri_Listings.';
COMMENT ON COLUMN public.organizations.es_listings_alias IS 'ES alias for MLS/active listings. From legacy Configuration_ElasticSearch.Alias_Listings.';
COMMENT ON COLUMN public.organizations.es_offline_alias  IS 'ES alias for offline/pocket listings. From legacy Configuration_ElasticSearch.Alias_OfflineListings.';

-- ── B: CRM listing data tables ────────────────────────────────────────────────

-- Listing notes (agent annotations on any listing)
CREATE TABLE IF NOT EXISTS listing_notes (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id    UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  listing_id  TEXT        NOT NULL,   -- ES document _id  e.g. "756-l-757-dcdc2243598"
  note        TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_listing_notes_listing  ON listing_notes (listing_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_listing_notes_agent    ON listing_notes (agent_id)   WHERE deleted_at IS NULL;

-- Listing expenses
CREATE TABLE IF NOT EXISTS listing_expenses (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id     UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  listing_id   TEXT        NOT NULL,
  expense_date DATE        NOT NULL,
  category     TEXT        NOT NULL,
  amount       NUMERIC(12,2) NOT NULL,
  comments     TEXT,
  attachments  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_listing_expenses_listing ON listing_expenses (listing_id) WHERE deleted_at IS NULL;

-- Showing events (appointment scheduling on listings)
CREATE TABLE IF NOT EXISTS listing_showings (
  id                     UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                 UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id               UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  listing_id             TEXT        NOT NULL,
  listing_agent_id       TEXT,                   -- agent responsible for the listing
  contact_id             UUID        REFERENCES contacts(id) ON DELETE SET NULL,  -- showing agent
  buyer                  TEXT,
  start_at               TIMESTAMPTZ NOT NULL,
  end_at                 TIMESTAMPTZ NOT NULL,
  status                 INTEGER     NOT NULL DEFAULT 0,
  note                   TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at             TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_listing_showings_listing ON listing_showings (listing_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_listing_showings_agent   ON listing_showings (agent_id)   WHERE deleted_at IS NULL;

-- Showing instructions (access details for a specific listing)
CREATE TABLE IF NOT EXISTS listing_instructions (
  listing_id           TEXT        PRIMARY KEY,   -- one row per listing
  org_id               UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id             UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  actively_shown       BOOLEAN     NOT NULL DEFAULT true,
  vacant               BOOLEAN     NOT NULL DEFAULT false,
  showing_instruction  INTEGER,    -- FK to legacy option list
  entry_instruction    INTEGER,    -- FK to legacy option list
  instruction_detail   TEXT,
  special_notes        TEXT,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0026_listing_tables_and_es_config', now(),
        'Add ES config (es_url, es_listings_alias, es_offline_alias) to organizations; create listing_notes, listing_expenses, listing_showings, listing_instructions tables')
ON CONFLICT (version) DO NOTHING;

COMMIT;
