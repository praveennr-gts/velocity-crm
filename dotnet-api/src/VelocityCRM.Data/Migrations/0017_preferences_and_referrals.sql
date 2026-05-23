-- 0017_preferences_and_referrals.sql
-- Buyer/Seller/Renter/Landlord preferences + lead referral tracking.
--
-- Sources: CRM_Staging.dbo.BuyerPreference, RenterPreference, SellerPreference,
--          LandlordPreference, RenterListingPreference, SellerListingPreference,
--          LandlordListingPreference, Lead_ReferralInfo, Lead_ReferralSources (source lookups),
--          Lead_ReferralCategory (11 categories), LeadsHandler: AddLeadReferralInfo action.

BEGIN;

-- ─── 1. contact_buyer_preferences ────────────────────────────────────────────
-- Stores what a buyer contact is looking for in a property.
-- One row per contact (upsert pattern). Mirrors legacy BuyerPreference.

CREATE TABLE IF NOT EXISTS contact_buyer_preferences (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id          UUID        NOT NULL UNIQUE REFERENCES contacts(id) ON DELETE CASCADE,
  -- Budget
  min_price           NUMERIC(14, 2),
  max_price           NUMERIC(14, 2),
  -- Property
  property_type       TEXT[],              -- e.g. {'Residential', 'Condo', 'Commercial'}
  min_bedrooms        SMALLINT,
  max_bedrooms        SMALLINT,
  min_bathrooms       SMALLINT,
  max_bathrooms       SMALLINT,
  min_sqft            INTEGER,
  max_sqft            INTEGER,
  -- Location
  locations           TEXT[],              -- cities, neighborhoods, zip codes
  must_have_features  TEXT[],              -- e.g. {'Pool', 'Garage', 'Waterfront'}
  -- Timeline
  purchase_timeline   TEXT,               -- 'Immediately', '1-3 months', '3-6 months', '6+ months'
  pre_approved        BOOLEAN,
  pre_approval_amount NUMERIC(14, 2),
  -- Notes
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER contact_buyer_prefs_set_updated_at
  BEFORE UPDATE ON contact_buyer_preferences
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 2. contact_renter_preferences ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS contact_renter_preferences (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id          UUID        NOT NULL UNIQUE REFERENCES contacts(id) ON DELETE CASCADE,
  -- Budget
  min_rent            NUMERIC(14, 2),
  max_rent            NUMERIC(14, 2),
  -- Property
  property_type       TEXT[],
  min_bedrooms        SMALLINT,
  max_bedrooms        SMALLINT,
  min_bathrooms       SMALLINT,
  max_bathrooms       SMALLINT,
  min_sqft            INTEGER,
  max_sqft            INTEGER,
  furnished           BOOLEAN,
  pets_allowed        BOOLEAN,
  -- Location
  locations           TEXT[],
  must_have_features  TEXT[],
  -- Timeline
  move_in_date        DATE,
  lease_term          TEXT,               -- '1 month', '6 months', '1 year', 'Flexible'
  -- Notes
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER contact_renter_prefs_set_updated_at
  BEFORE UPDATE ON contact_renter_preferences
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 3. contact_seller_preferences ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS contact_seller_preferences (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id          UUID        NOT NULL UNIQUE REFERENCES contacts(id) ON DELETE CASCADE,
  -- Property details
  property_address    TEXT,
  property_city       TEXT,
  property_state      TEXT,
  property_zip        TEXT,
  property_type       TEXT,
  bedrooms            SMALLINT,
  bathrooms           SMALLINT,
  sqft                INTEGER,
  year_built          SMALLINT,
  -- Pricing
  estimated_value     NUMERIC(14, 2),
  asking_price        NUMERIC(14, 2),
  mortgage_balance    NUMERIC(14, 2),
  -- Timeline
  target_close_date   DATE,
  motivation          TEXT,               -- 'Upsizing', 'Downsizing', 'Relocation', 'Investment', 'Other'
  -- Notes
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER contact_seller_prefs_set_updated_at
  BEFORE UPDATE ON contact_seller_preferences
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 4. contact_landlord_preferences ─────────────────────────────────────────

CREATE TABLE IF NOT EXISTS contact_landlord_preferences (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id          UUID        NOT NULL UNIQUE REFERENCES contacts(id) ON DELETE CASCADE,
  -- Property
  property_type       TEXT[],
  number_of_units     INTEGER,
  -- Location
  locations           TEXT[],
  -- Goals
  target_rent_min     NUMERIC(14, 2),
  target_rent_max     NUMERIC(14, 2),
  lease_term_pref     TEXT,
  accepts_pets        BOOLEAN,
  accepts_section8    BOOLEAN,
  -- Notes
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER contact_landlord_prefs_set_updated_at
  BEFORE UPDATE ON contact_landlord_preferences
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 5. lead_listing_preferences ─────────────────────────────────────────────
-- Per-lead property preferences tied to a specific inquiry / listing association.
-- Mirrors legacy RenterListingPreference, SellerListingPreference, etc.
-- Captures the specific requirements expressed in the inquiry (as opposed to
-- the broader contact-level preferences above).

CREATE TABLE IF NOT EXISTS lead_listing_preferences (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id             UUID        NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  preference_type     TEXT        NOT NULL,  -- 'buyer' | 'renter' | 'seller' | 'landlord'
  -- Filters expressed in the inquiry
  min_price           NUMERIC(14, 2),
  max_price           NUMERIC(14, 2),
  min_bedrooms        SMALLINT,
  max_bedrooms        SMALLINT,
  min_bathrooms       SMALLINT,
  max_bathrooms       SMALLINT,
  property_types      TEXT[],
  locations           TEXT[],
  features            TEXT[],
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_listing_prefs_lead
  ON lead_listing_preferences (lead_id);

CREATE TRIGGER lead_listing_prefs_set_updated_at
  BEFORE UPDATE ON lead_listing_preferences
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 6. lead_referral_sources ─────────────────────────────────────────────────
-- Global lookup seeded from CRM_Staging.dbo.Lead_ReferralSources.

CREATE TABLE IF NOT EXISTS lead_referral_sources (
  id          UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT    UNIQUE NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed the first 20 canonical sources (full list has 100+ custom entries)
INSERT INTO lead_referral_sources (name) VALUES
  ('ACS Relocation'), ('Action Pro Realty'), ('Agent Machine'), ('Agent Pronto'),
  ('Agent to Agent'), ('AIRES'), ('Alliance SIR'), ('Altair Global Relocation'),
  ('American Transitions'), ('Antigen Realty LLC'), ('Broker to Broker'),
  ('Call-In'), ('Corporate'), ('Personal Referral'), ('REO'),
  ('SIR B2B'), ('SIR Corp'), ('Third Party'), ('Web'), ('Other')
ON CONFLICT (name) DO NOTHING;

-- ─── 7. lead_referral_categories ─────────────────────────────────────────────
-- 11 categories from CRM_Staging.dbo.Lead_ReferralCategory.

CREATE TABLE IF NOT EXISTS lead_referral_categories (
  id          UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT    UNIQUE NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO lead_referral_categories (name) VALUES
  ('Agent Registered'), ('Agent to Agent'), ('Broker to Broker'), ('Call-In'),
  ('Corporate'), ('Personal Referral'), ('REO'), ('SIR B2B'), ('SIR Corp'),
  ('Third Party'), ('Web')
ON CONFLICT (name) DO NOTHING;

-- ─── 8. lead_referrals ────────────────────────────────────────────────────────
-- Referral business tracking. Mirrors CRM_Staging.dbo.Lead_ReferralInfo.
-- Matches all fields from LeadsHandler.AddLeadReferralInfo action.

CREATE TABLE IF NOT EXISTS lead_referrals (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id             UUID        REFERENCES leads(id) ON DELETE SET NULL,
  agent_id            UUID        REFERENCES agents(id) ON DELETE SET NULL,
  referral_type       INTEGER,                    -- 1=inbound, 2=outbound (legacy ReferralType)
  -- Referral parties
  referral_source_id  UUID        REFERENCES lead_referral_sources(id),
  referral_source     TEXT,                       -- freetext fallback if not in catalog
  referring_agent     TEXT,
  receiving_broker    TEXT,
  broker_contact      TEXT,
  broker_phone        TEXT,
  -- Client info
  client_name         TEXT,
  client_phone        TEXT,
  service             TEXT,                       -- 'Buy', 'Sell', 'Rent', etc.
  category_id         UUID        REFERENCES lead_referral_categories(id),
  property_address    TEXT,
  -- Financials
  contract_price      NUMERIC(14, 2),
  sale_price          NUMERIC(14, 2),
  agent_fee           NUMERIC(10, 4),             -- referral fee %/amount
  referral_due_out    NUMERIC(14, 2),
  action_commission   NUMERIC(14, 2),
  referral_received   NUMERIC(14, 2),
  referral_paid_out   NUMERIC(14, 2),
  paid_to_cartus      NUMERIC(14, 2),
  paid_to_agent       NUMERIC(14, 2),
  -- Dates
  referral_date       DATE,
  follow_up_date      DATE,
  closing_date        DATE,
  check_mailed_date   DATE,
  -- Status
  status              TEXT,                       -- free-text status from legacy
  is_registered       BOOLEAN,
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_referrals_lead
  ON lead_referrals (lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_referrals_agent
  ON lead_referrals (agent_id) WHERE agent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_referrals_org_date
  ON lead_referrals (org_id, referral_date DESC NULLS LAST);

CREATE TRIGGER lead_referrals_set_updated_at
  BEFORE UPDATE ON lead_referrals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── Migration record ─────────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0017_preferences_and_referrals',
  now(),
  'Contact preferences (buyer/renter/seller/landlord), lead_listing_preferences, lead_referral_sources/categories (seeded), lead_referrals'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
