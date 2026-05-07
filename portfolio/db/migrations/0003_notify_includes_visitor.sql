-- 0003_notify_includes_visitor.sql
--
-- Extends the listing_message_created NOTIFY payload to include the
-- visitor's email and name. The CRM API uses these to map an event back
-- to the matching CRM contact (which is keyed by email + agentId), so it
-- can route the toast and update the right unread badge — without a
-- per-event SQL round trip.
--
-- payload shape (JSON):
--   { type, id, accountId, agentId, listingId, authorUserId, authorAgentId,
--     body, createdAt,
--     visitorEmail,        -- NEW: portfolio_users.email of the account's primary
--     visitorName }        -- NEW: portfolio_users.name (may be null)
--
-- Backwards-compatible: existing subscribers ignoring the extra fields are
-- unaffected. The Portfolio API SSE endpoint (visitor side) doesn't need
-- the new fields; the CRM API SSE endpoint does.

BEGIN;

CREATE OR REPLACE FUNCTION notify_listing_message_event() RETURNS trigger AS $$
DECLARE
  v_agent_id      uuid;
  v_visitor_email text;
  v_visitor_name  text;
BEGIN
  SELECT a.agent_id, u.email, u.name
    INTO v_agent_id, v_visitor_email, v_visitor_name
    FROM portfolio_accounts a
    LEFT JOIN portfolio_users u ON u.id = a.primary_user_id
   WHERE a.id = NEW.account_id;

  PERFORM pg_notify(
    'portfolio_events',
    json_build_object(
      'type',          'listing_message_created',
      'id',            NEW.id,
      'accountId',     NEW.account_id,
      'agentId',       v_agent_id,
      'listingId',     NEW.listing_id,
      'authorUserId',  NEW.author_user_id,
      'authorAgentId', NEW.author_agent_id,
      'body',          LEFT(NEW.body, 200),
      'createdAt',     NEW.created_at,
      'visitorEmail',  v_visitor_email,
      'visitorName',   v_visitor_name
    )::text
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

INSERT INTO schema_migrations (version, description) VALUES
  ('0003_notify_includes_visitor',
   'Extend listing_message_created NOTIFY payload with visitorEmail + visitorName for CRM-side contact matching.')
ON CONFLICT (version) DO NOTHING;

COMMIT;
