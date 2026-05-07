-- 0002_notify_triggers.sql
--
-- Realtime fan-out via Postgres LISTEN/NOTIFY.
--
-- Why this exists:
--   The CRM and visitor website both want sub-second updates when a chat
--   message is posted (and later: saved listings, status changes,
--   notifications). Polling has too much overhead at scale; SSE needs
--   something to push when there's news.
--
--   This migration installs an AFTER INSERT trigger on listing_messages
--   that emits a NOTIFY on a shared channel. The Portfolio API and CRM
--   API each open a dedicated `LISTEN portfolio_events` connection, fan
--   the payload out to their respective SSE subscribers (filtered by
--   visitor accountId / agent agentId), and the chat panels live-append
--   the new message without a refresh.
--
--   When the system grows beyond a single Postgres instance, swap the
--   transport for Redis Pub/Sub or NATS. The trigger + payload shape
--   stays the same; only the listener changes.
--
-- Channel name and payload contract:
--   Channel: 'portfolio_events'
--   Payload: JSON (text-serialized) with discriminator field `type`:
--     • type='listing_message_created' → see fields below
--   Future event types reuse the same channel; consumers branch on `type`.
--
-- Note on payload size:
--   Postgres NOTIFY caps the payload at 8000 bytes. We truncate the
--   message body to 200 chars so the SSE event stays small (UI uses it
--   only as a teaser; full body is fetched via GET /listing-messages
--   when the visitor/agent opens or scrolls into the thread).

BEGIN;

CREATE OR REPLACE FUNCTION notify_listing_message_event() RETURNS trigger AS $$
DECLARE
  v_agent_id uuid;
BEGIN
  -- Resolve the owning agent so CRM API subscribers can filter without an
  -- extra round-trip per event.
  SELECT agent_id INTO v_agent_id
    FROM portfolio_accounts
   WHERE id = NEW.account_id;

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
      'createdAt',     NEW.created_at
    )::text
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_listing_message_notify ON listing_messages;
CREATE TRIGGER trg_listing_message_notify
AFTER INSERT ON listing_messages
FOR EACH ROW EXECUTE FUNCTION notify_listing_message_event();

INSERT INTO schema_migrations (version, description) VALUES
  ('0002_notify_triggers',
   'AFTER INSERT trigger on listing_messages emits LISTEN/NOTIFY events on portfolio_events channel for SSE fan-out.')
ON CONFLICT (version) DO NOTHING;

COMMIT;
