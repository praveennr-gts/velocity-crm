-- Migration 0028: Enter Listings — manually entered listing management
-- Tables for broker/agent-entered listings (not in Elasticsearch).
-- These flow through: entered → inactive review → active/published to ES.
--
-- Reference tables seeded from legacy CRM_Staging EL_* tables.
-- TODO: verify seed values against live legacy DB if any discrepancy found.

BEGIN;

-- ── Reference / configuration tables ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS el_listing_types (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_listing_types (id, name) VALUES
  (1, 'Sales'),
  (2, 'Rentals'),
  (3, 'Commercial')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_listing_statuses (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_listing_statuses (id, name) VALUES
  (1, 'Active'),
  (2, 'Inactive'),
  (3, 'Pending Review'),
  (4, 'Under Construction'),
  (5, 'Expired')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_property_types (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_property_types (id, name) VALUES
  (1,  'Condominium'),
  (2,  'Single Family'),
  (3,  'Townhouse'),
  (4,  'Co-op'),
  (5,  'Multi-Family'),
  (6,  'Land'),
  (7,  'Commercial'),
  (8,  'Rental'),
  (9,  'Other'),
  (10, 'Villa'),
  (11, 'Farm / Ranch')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_financial_time_periods (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_financial_time_periods (id, name) VALUES
  (1, 'Monthly'),
  (2, 'Annual'),
  (3, 'Weekly'),
  (4, 'Daily')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_openhouse_times (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_openhouse_times (id, name) VALUES
  (1,  '10:00 AM - 12:00 PM'),
  (2,  '11:00 AM - 1:00 PM'),
  (3,  '12:00 PM - 2:00 PM'),
  (4,  '1:00 PM - 3:00 PM'),
  (5,  '2:00 PM - 4:00 PM'),
  (6,  '3:00 PM - 5:00 PM'),
  (7,  '4:00 PM - 6:00 PM'),
  (8,  '5:00 PM - 7:00 PM'),
  (9,  '10:00 AM - 2:00 PM'),
  (10, '12:00 PM - 4:00 PM')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_openhouse_types (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_openhouse_types (id, name) VALUES
  (1, 'Public Open House'),
  (2, 'Broker Open'),
  (3, 'Virtual Open House')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_phone_types (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_phone_types (id, name) VALUES
  (1, 'Mobile'),
  (2, 'Office'),
  (3, 'Home'),
  (4, 'Fax'),
  (5, 'Direct')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_representations (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_representations (id, name) VALUES
  (1, 'Seller'),
  (2, 'Buyer'),
  (3, 'Dual Agency'),
  (4, 'Landlord'),
  (5, 'Tenant')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_amenities_categories (
    id   INT  PRIMARY KEY,
    name TEXT NOT NULL
);
INSERT INTO el_amenities_categories (id, name) VALUES
  (1, 'Interior Features'),
  (2, 'Exterior Features'),
  (3, 'Community Amenities'),
  (4, 'Building Features'),
  (5, 'Utilities & Systems')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS el_amenities (
    id          INT  PRIMARY KEY,
    name        TEXT NOT NULL,
    category_id INT  REFERENCES el_amenities_categories(id),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO el_amenities (id, name, category_id) VALUES
  -- Interior Features
  (1,  'Fireplace',        1),
  (2,  'Hardwood Floors',  1),
  (3,  'Central A/C',      1),
  (4,  'In-Unit Laundry',  1),
  (5,  'Walk-in Closet',   1),
  (6,  'Home Office',      1),
  -- Exterior Features
  (7,  'Terrace / Balcony',2),
  (8,  'Private Garden',   2),
  (9,  'Pool',             2),
  (10, 'Garage',           2),
  (11, 'Driveway',         2),
  -- Community Amenities
  (12, 'Doorman',          3),
  (13, 'Concierge',        3),
  (14, 'Gym / Fitness',    3),
  (15, 'Rooftop Deck',     3),
  (16, 'Elevator',         3),
  (17, 'Storage',          3),
  -- Building Features
  (18, 'Gated Entry',      4),
  (19, 'Virtual Doorman',  4),
  (20, 'Live-in Super',    4),
  -- Utilities
  (21, 'Gas Included',     5),
  (22, 'Heat Included',    5),
  (23, 'Electric Included',5),
  (24, 'Water Included',   5)
ON CONFLICT (id) DO NOTHING;

-- ── Main enter_listings table ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS enter_listings (
    id                      SERIAL       PRIMARY KEY,
    org_id                  UUID         NOT NULL REFERENCES organizations(id),
    agent_id                UUID         NOT NULL REFERENCES agents(id),
    -- Listing identity
    id_listing_type         INT          REFERENCES el_listing_types(id),
    id_listing_status       INT          NOT NULL DEFAULT 2 REFERENCES el_listing_statuses(id),
    id_property_type        INT          REFERENCES el_property_types(id),
    id_listing              TEXT         UNIQUE,     -- ES listing ID once published
    id_mls                  TEXT,                    -- MLS number
    -- Address
    address                 TEXT,
    unit_apt_id             TEXT,
    addr_display            TEXT,
    addr_country            TEXT,
    addr_city               TEXT,
    addr_state              TEXT,
    addr_state_abbr         TEXT,
    addr_zip                TEXT,
    addr_neighborhood       TEXT,
    subdivision             TEXT,
    built_year              INT,
    building_name           TEXT,
    -- Region IDs (for address resolution in Affinity)
    addr_country_id_region  TEXT,
    addr_city_id_region     TEXT,
    addr_state_id_region    TEXT,
    addr_zip_id_region      TEXT,
    addr_neighborhood_id_region TEXT,
    -- Financial
    price                   NUMERIC(15,2),
    listed_price            NUMERIC(15,2),
    sold_price              NUMERIC(15,2),
    sold_date               DATE,
    real_estate_tax_annual  NUMERIC(12,2),
    real_estate_tax_monthly NUMERIC(12,2),
    -- Property specs
    bedroom                 INT,
    baths_full              INT,
    baths_partial           INT,
    sq_feet_interior        INT,
    lot_acreage             NUMERIC(10,4),
    rooms_total             INT,
    area_description        TEXT,
    -- School
    school_district_id      TEXT,
    school_elementary       TEXT,
    school_middle           TEXT,
    school_high             TEXT,
    -- Config
    id_financial_time_period INT         REFERENCES el_financial_time_periods(id),
    id_language             INT,
    process_status          INT          NOT NULL DEFAULT 0,
    -- Lifecycle
    date_created            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    date_last_updated       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    deleted_at              TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS enter_listings_org_agent_idx
    ON enter_listings (org_id, agent_id);
CREATE INDEX IF NOT EXISTS enter_listings_status_idx
    ON enter_listings (id_listing_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS enter_listings_id_mls_idx
    ON enter_listings (id_mls) WHERE id_mls IS NOT NULL;

-- ── Enter listing agents (associated selling agents) ───────────────────────

CREATE TABLE IF NOT EXISTS enter_listing_agents (
    id              SERIAL PRIMARY KEY,
    listing_id      INT    NOT NULL REFERENCES enter_listings(id) ON DELETE CASCADE,
    id_agent        TEXT,                        -- legacy agent ID
    agent_name      TEXT,
    email           TEXT,
    phone_1         TEXT,
    phone_2         TEXT,
    id_phone_1_type INT    REFERENCES el_phone_types(id),
    id_phone_2_type INT    REFERENCES el_phone_types(id),
    id_representation INT  REFERENCES el_representations(id),
    id_app_user     INT,                         -- legacy AppUser ID
    is_primary      BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS enter_listing_agents_listing_idx
    ON enter_listing_agents (listing_id);

-- ── Open houses ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS enter_listing_open_houses (
    id                  SERIAL PRIMARY KEY,
    listing_id          INT    NOT NULL REFERENCES enter_listings(id) ON DELETE CASCADE,
    open_house_date     DATE,
    id_open_house_time  INT    REFERENCES el_openhouse_times(id),
    id_open_house_type  INT    REFERENCES el_openhouse_types(id),
    open_house_time_str TEXT,
    open_house_url      TEXT
);

CREATE INDEX IF NOT EXISTS enter_listing_open_houses_listing_idx
    ON enter_listing_open_houses (listing_id);

-- ── Multimedia (photos, floor plans, virtual tours, videos) ──────────────

CREATE TABLE IF NOT EXISTS enter_listing_multimedia (
    id                SERIAL PRIMARY KEY,
    listing_id        INT    NOT NULL REFERENCES enter_listings(id) ON DELETE CASCADE,
    path              TEXT   NOT NULL,
    type              INT    NOT NULL DEFAULT 1, -- 1=Photo, 4=FloorPlan, 16=VirtualTour, 32=Video
    order_no          INT    NOT NULL DEFAULT 0,
    caption           TEXT,
    title             TEXT,
    uploader_agent_id UUID   REFERENCES agents(id),
    uploaded_date     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS enter_listing_multimedia_listing_idx
    ON enter_listing_multimedia (listing_id, type, order_no);

-- ── Amenities (many-to-many) ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS enter_listing_amenities (
    listing_id   INT NOT NULL REFERENCES enter_listings(id) ON DELETE CASCADE,
    amenity_id   INT NOT NULL REFERENCES el_amenities(id),
    PRIMARY KEY (listing_id, amenity_id)
);

INSERT INTO schema_migrations (version, description)
VALUES ('0028', 'Enter listings schema with reference tables and seed data')
ON CONFLICT DO NOTHING;

COMMIT;
