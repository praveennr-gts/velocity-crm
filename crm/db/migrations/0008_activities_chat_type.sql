-- 0008_activities_chat_type.sql
--
-- Adds 'Chat' as a first-class activity type (alongside Call/Tour/Meeting/
-- Email/Text/Web) and introduces a generic `direction` column so chat,
-- email, and text rows can record inbound vs outbound without overloading
-- subtype.
--
-- Why this exists:
--   The Portfolio service runs per-listing visitor↔agent chat threads
--   (table `listing_messages`). For the agent's unified contact timeline
--   we project each chat conversation into one or more `activities` rows.
--   To avoid timeline noise (10 messages in 60 seconds = 10 rows), the
--   Portfolio API collapses bursts at write time: within a 30-minute
--   window for the same (contact, listing-thread, direction), we update
--   the existing activity row instead of inserting a new one. See
--   crm-bridge.ts → logCrmChatActivity for the exact rule.
--
-- Storage shape for a Chat activity row:
--   • type         = 'Chat'
--   • source       = 'portfolio'
--   • direction    = 'inbound' | 'outbound'
--   • subtype      = listing address, or 'Direct message' for null-listing threads
--   • subject      = latest message preview (~200 chars)
--   • message      = latest message body, full
--   • external_id  = 'chat-thread:{listingId}'  OR  'chat-thread:direct'
--                    Stable per (contact, thread). Burst-lookup keys on
--                    (source, external_id, direction).
--   • invitees     = jsonb metadata: { count, listingId, lastMessageId }
--   • dt / d       = latest message timestamp
--
-- Indexes:
--   The existing (source, external_id) partial index already accelerates the
--   burst-lookup query. We add one composite for the in-window scan that
--   also filters by direction and dt (the hot path for collapse decisions).
--
-- Forward-compat:
--   `direction` is nullable so existing Call/Tour/Meeting/Web rows are
--   unaffected. Email/Text writers can start populating it opportunistically
--   without a backfill — NULL means "unspecified".

BEGIN;

-- ── Type whitelist ─────────────────────────────────────────────────────
ALTER TABLE activities DROP CONSTRAINT ck_activities_type;
ALTER TABLE activities ADD  CONSTRAINT ck_activities_type
  CHECK (type IN ('Call','Tour','Meeting','Email','Text','Web','Chat'));

-- ── Direction column ───────────────────────────────────────────────────
ALTER TABLE activities ADD COLUMN direction TEXT;
ALTER TABLE activities ADD CONSTRAINT ck_activities_direction
  CHECK (direction IS NULL OR direction IN ('inbound','outbound'));

COMMENT ON COLUMN activities.direction IS
  'inbound | outbound | NULL. Populated for Chat (always); future Email/Text writers may populate. NULL = unspecified.';

-- ── Burst-collapse index ───────────────────────────────────────────────
-- Hot path: GET the most recent Chat row for (agent, contact, thread, direction)
-- to decide whether to UPDATE-and-collapse or INSERT-new. We already have
-- (source, external_id) covering the source+thread predicate; this partial
-- index covers the additional direction+dt filter cheaply.
CREATE INDEX activities_chat_collapse_idx
  ON activities (agent_id, contact_id, external_id, direction, dt DESC)
  WHERE type = 'Chat' AND deleted_at IS NULL;
COMMENT ON INDEX activities_chat_collapse_idx IS
  'Burst-collapse lookup: find the most recent Chat row for a (contact, thread, direction) tuple within the configurable window (default 30 min). Partial — only Chat rows pay the index cost.';

-- ── Type comment refresh ───────────────────────────────────────────────
COMMENT ON COLUMN activities.type IS
  'Call | Tour | Meeting | Email | Text | Web | Chat. Web = system event from a Portfolio website (registration, listing save). Chat = visitor↔agent conversation, projected from listing_messages with burst-collapse.';

INSERT INTO schema_migrations (version, description) VALUES
  ('0008', 'activities_chat_type — Chat type + direction column + burst-collapse index')
ON CONFLICT (version) DO NOTHING;

COMMIT;
