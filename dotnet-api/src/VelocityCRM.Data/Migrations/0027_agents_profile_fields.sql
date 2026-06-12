-- Migration 0027: Agent profile fields needed for legacy listing migration
-- Adds fields used in ViewMyListings agent/contact display and listing scoping.
-- Fields sourced from legacy AppUser (IApplicationUser) and UserContext.

BEGIN;

ALTER TABLE agents
    ADD COLUMN IF NOT EXISTS phone              TEXT,
    ADD COLUMN IF NOT EXISTS profile_image_url TEXT,
    ADD COLUMN IF NOT EXISTS agent_title        TEXT,
    ADD COLUMN IF NOT EXISTS website_url        TEXT,
    ADD COLUMN IF NOT EXISTS utc_offset_minutes INT  NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_team_leader     BOOLEAN NOT NULL DEFAULT FALSE;

-- Update the seed agent with defaults so listings resolve correctly
UPDATE agents
SET utc_offset_minutes = -240   -- EDT (UTC-4) default; update per environment
WHERE utc_offset_minutes = 0;

INSERT INTO schema_migrations (version, description) VALUES ('0027', 'Agent profile fields for legacy listing migration') ON CONFLICT DO NOTHING;

COMMIT;
