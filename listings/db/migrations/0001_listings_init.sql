-- 0001_listings_init.sql
-- Initial schema for the Listings service.
--
-- This database is a TEMPORARY local stand-in for the production listings
-- source. In production the listings come from MLS / a third-party listings
-- service that this project does NOT own. The shape below is designed to
-- mirror what an MLS-mirror table would look like, so:
--
--   1. The CRM frontend + API can interact with listings the same way they
--      will in production (via SELECTs over a typed schema).
--   2. When Jeya wires up the real listings source, he can either:
--        a) Point LISTINGS_DATABASE_URL at the real DB (if shape matches), or
--        b) Replace listings/db/client.ts with HTTP calls to a listings
--           service, leaving the API + frontend code untouched.
--
-- See listings/README.md for the design notes and read-only role contract.

CREATE TABLE listings (
  -- Primary key is TEXT to match the MLS pattern (provider id is a string).
  -- In dev the value is generated from stableUid(addr|city) in JS so existing
  -- saved_listings.listing_id references resolve. In production the value
  -- would be the MLS provider's own id.
  id              TEXT PRIMARY KEY,

  -- Source attribution. Nullable in dev because the seed has no MLS feed.
  -- When a real feed lands these become NOT NULL and uniquely identify the
  -- record across the source system.
  mls_provider    TEXT,                              -- e.g. 'rets:flexmls', 'bridge:trestle'
  mls_listing_id  TEXT,                              -- raw provider id (untransformed)

  -- Core listing fields. State is parsed from the seed's "City, ST" strings
  -- where present; zip / lat / lng are placeholders for future MLS data.
  addr            TEXT NOT NULL,
  city            TEXT NOT NULL,
  state           TEXT,
  zip             TEXT,
  lat             NUMERIC(10,7),
  lng             NUMERIC(10,7),

  -- Pricing + structural details.
  price           BIGINT NOT NULL,                   -- whole-dollar; cents not needed
  beds            SMALLINT,
  baths           SMALLINT,
  sqft            INTEGER,
  lot_acres       NUMERIC(10,2),

  -- Categorization. type/status currently use plaintext to match the JS
  -- LISTING_DATA shape; production will likely move to FK to dimension tables
  -- or a CHECK constraint enumerating allowed values.
  type            TEXT NOT NULL,                     -- 'Single Family' | 'Condominium' | 'Co-op' | 'Townhouse' | ...
  status          TEXT NOT NULL,                     -- 'Listed' | 'Contract' | 'Reduced' | 'Increased' | ...

  -- Descriptive content.
  description     TEXT,
  photos          JSONB NOT NULL DEFAULT '[]'::jsonb,  -- array of URLs

  -- Provenance / freshness. synced_at lets us know how fresh the record is
  -- when MLS sync jobs come online; created_at and updated_at are standard
  -- audit fields on every row.
  synced_at       TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Indexes ────────────────────────────────────────────────────────────────
-- The Listings tab in the CRM filters by price, beds, baths, sqft, type.
-- Single-column indexes are sufficient for the current scale (~30 demo rows,
-- thousands in production). Jeya should review when real data arrives —
-- multi-column / partial indexes / GIN on jsonb may pay off depending on
-- actual query patterns.
CREATE INDEX idx_listings_price  ON listings(price);
CREATE INDEX idx_listings_beds   ON listings(beds);
CREATE INDEX idx_listings_baths  ON listings(baths);
CREATE INDEX idx_listings_sqft   ON listings(sqft);
CREATE INDEX idx_listings_type   ON listings(type);
CREATE INDEX idx_listings_status ON listings(status);
CREATE INDEX idx_listings_city   ON listings(city);

-- Future indexes Jeya may want once real data lands:
--   CREATE INDEX idx_listings_fts ON listings USING GIN (
--     to_tsvector('english', addr || ' ' || city || ' ' || COALESCE(description,''))
--   );
--   CREATE INDEX idx_listings_geom ON listings USING GIST (point(lng::float8, lat::float8));
--   CREATE INDEX idx_listings_synced_at ON listings(synced_at);   -- for stale-row sweeps

-- updated_at auto-bumps on every UPDATE so callers don't have to remember to
-- write it. Matches the same pattern used in crm/db migrations.
CREATE OR REPLACE FUNCTION trg_listings_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER listings_set_updated_at
  BEFORE UPDATE ON listings
  FOR EACH ROW
  EXECUTE FUNCTION trg_listings_set_updated_at();
