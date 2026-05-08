-- 0005_messages_listing_optional.sql
--
-- Make listing_id nullable on listing_messages so we can store
-- "direct messages" — agent ↔ visitor conversations not tied to any
-- specific listing.
--
-- Why this exists:
--   The agent often wants to reach out to a visitor outside any
--   listing context — "Hey, I have some new condos that match your
--   profile, want to chat?" or just a friendly check-in. Today every
--   chat row requires a listing_id, so this conversation has nowhere
--   to live. We split the conceptual "thread" into two flavors stored
--   in the same table:
--     • Per-listing thread (listing_id IS NOT NULL) — what we have today
--     • Direct thread       (listing_id IS NULL)    — new
--   The same routes serve both; clients filter by listingId being null
--   or set.
--
-- Backwards compatibility:
--   • Existing rows have listing_id set; they stay valid.
--   • The /listing-messages POST schema gets `listingId` made optional
--     in a follow-up code change (this migration only relaxes the DB).
--   • The thread index (account_id, listing_id, created_at) still works
--     for both null and non-null listing_id.

BEGIN;

ALTER TABLE listing_messages
  ALTER COLUMN listing_id DROP NOT NULL;

-- The thread index must keep being efficient for direct threads too,
-- which all share listing_id=NULL within an account. The existing
-- composite index handles this fine since Postgres indexes nulls.

COMMENT ON COLUMN listing_messages.listing_id IS
  'MLS listing id (same value used in saved_listings) when this is a per-listing thread, NULL when this is a direct thread between the agent and the account.';

INSERT INTO schema_migrations (version, description) VALUES
  ('0005_messages_listing_optional',
   'Allow listing_messages.listing_id NULL for direct (no-listing) threads.')
ON CONFLICT (version) DO NOTHING;

COMMIT;
