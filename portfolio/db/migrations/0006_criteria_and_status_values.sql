-- Migration 0006: Add criteria JSONB + expand status CHECK values
-- Database: affinity
--
-- criteria JSONB: saved searches need to store range + option-string + array
-- values that don't fit scalar columns (price/sqft = {min,max} ranges,
-- beds/baths = '4+'/'3+' strings, types = string[]).
-- Frontend round-trips the whole object verbatim.
--
-- Status additions: 'Go Tour' and 'Toured' are used by the Listings tab
-- (TourPane sets status → 'Go Tour'; after a showing it becomes 'Toured').
-- The old CHECK is dropped and replaced with the full set.

BEGIN;

-- Add criteria column for saved searches
ALTER TABLE portfolio.saved_entries
    ADD COLUMN IF NOT EXISTS criteria JSONB;

-- Replace status CHECK to include Go Tour + Toured
ALTER TABLE portfolio.saved_entries
    DROP CONSTRAINT IF EXISTS saved_entries_status_check;

ALTER TABLE portfolio.saved_entries
    ADD CONSTRAINT saved_entries_status_check
    CHECK (status IN (
        'Interested', 'Suggested', 'Not Interested', 'Viewing',
        'Go Tour', 'Toured'
    ));

INSERT INTO schema_migrations (version) VALUES ('0006') ON CONFLICT DO NOTHING;

COMMIT;
