-- Migration 0002: Saved entries (listings + searches), notes, and folder assignments
-- Database: affinity
-- Mirrors:
--   RE_RENO_Personalization.[dbo].[Saved_Searches_Listings]
--   RE_RENO_Personalization.[dbo].[Saved_Searches_Listings_Supplement]
--   RE_RENO_Personalization.[dbo].[Saved_ListingFolder_DE_SmarterAgent]
--
-- NOTE: A single table (saved_entries) handles both saved listings and saved
-- searches — same as the real Affinity schema. entry_type discriminates:
--   'Listing' → call_string = ES listing ID (e.g. "180-l-84399-nfvqh3")
--               search_location = NULL
--   'Search'  → call_string = search URL path (e.g. "/eng/sales/cri")
--               search_location = location code (e.g. "CRI:0")

BEGIN;

CREATE TABLE IF NOT EXISTS portfolio.saved_entries (
    id              SERIAL PRIMARY KEY,
    id_client       INT NOT NULL,
    id_website      INT NOT NULL,
    id_user         INT NOT NULL REFERENCES portfolio.users(id_user) ON DELETE CASCADE,
    entry_type      TEXT NOT NULL CHECK (entry_type IN ('Listing', 'Search')),
    channel         TEXT NOT NULL DEFAULT 'sales',
    call_string     TEXT NOT NULL,
    search_location TEXT,
    price           TEXT,
    bedroom         INT,
    baths_full      INT,
    baths_partial   INT,
    title           TEXT,
    is_alert        BOOLEAN NOT NULL DEFAULT FALSE,
    alert_type      INT NOT NULL DEFAULT 0,
    -- CRM overlay: agent assigns status after visitor saves or agent suggests
    status          TEXT CHECK (status IN ('Interested', 'Suggested', 'Not Interested', 'Viewing', NULL)),
    suggested_by    TEXT,           -- agent UUID who suggested this listing
    suggested_at    TIMESTAMPTZ,
    mark_to_delete  BOOLEAN NOT NULL DEFAULT FALSE,
    date_created    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_modified   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS saved_entries_user_type_idx
    ON portfolio.saved_entries (id_user, entry_type)
    WHERE mark_to_delete = FALSE;

CREATE INDEX IF NOT EXISTS saved_entries_client_website_idx
    ON portfolio.saved_entries (id_client, id_website);

CREATE INDEX IF NOT EXISTS saved_entries_call_string_idx
    ON portfolio.saved_entries (call_string)
    WHERE entry_type = 'Listing' AND mark_to_delete = FALSE;

-- Key-value extension for saved entries (mirrors Saved_Searches_Listings_Supplement)
-- Currently used for user notes on saved listings (field_name = 'Note').
-- Kept generic to allow future extensibility without schema changes.
CREATE TABLE IF NOT EXISTS portfolio.saved_entry_fields (
    id              SERIAL PRIMARY KEY,
    id_client       INT NOT NULL,
    id_website      INT NOT NULL,
    id_user         INT NOT NULL REFERENCES portfolio.users(id_user) ON DELETE CASCADE,
    id_saved_entry  INT NOT NULL REFERENCES portfolio.saved_entries(id) ON DELETE CASCADE,
    field_name      TEXT NOT NULL DEFAULT 'Note',
    field_value     TEXT NOT NULL,
    date_created    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_modified   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS saved_entry_fields_entry_idx
    ON portfolio.saved_entry_fields (id_saved_entry);

-- Agent folder assignments (mirrors Saved_ListingFolder_DE_SmarterAgent)
-- Links saved listings to affiliate/agent groups.
CREATE TABLE IF NOT EXISTS portfolio.folder_entries (
    id                  SERIAL PRIMARY KEY,
    id_saved_entry      INT NOT NULL REFERENCES portfolio.saved_entries(id) ON DELETE CASCADE,
    source              INT NOT NULL DEFAULT 1,
    listing_aff_id      INT,
    listing_sub_aff_id  INT,
    date_added          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS folder_entries_saved_entry_idx
    ON portfolio.folder_entries (id_saved_entry);

CREATE INDEX IF NOT EXISTS folder_entries_aff_idx
    ON portfolio.folder_entries (listing_aff_id)
    WHERE listing_aff_id IS NOT NULL;

INSERT INTO schema_migrations (version) VALUES ('0002') ON CONFLICT DO NOTHING;

COMMIT;
