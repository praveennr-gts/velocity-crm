-- Migration 0003: Visitor ↔ Agent messaging
-- Database: affinity
-- New feature — no MS SQL equivalent.
--
-- Flow:
--   Visitor sends message on Affinity website
--     → written here (sender_type = 'visitor')
--     → Fastify NOTIFY pushes real-time event to agent
--     → .NET creates activity record in velocity DB (crm_activity_id stored here)
--     → if no contact exists for visitor → .NET creates lead (crm_contact_id stored here)
--   Agent replies from Velocity inbox
--     → written here (sender_type = 'agent')
--     → Fastify NOTIFY pushes real-time event to visitor on Affinity website
--
-- id_saved_entry is nullable: NULL = general support chat (no specific listing)

BEGIN;

CREATE TABLE IF NOT EXISTS portfolio.messages (
    id              SERIAL PRIMARY KEY,
    id_client       INT NOT NULL,
    id_website      INT NOT NULL,
    id_user         INT NOT NULL REFERENCES portfolio.users(id_user) ON DELETE CASCADE,
    id_saved_entry  INT REFERENCES portfolio.saved_entries(id) ON DELETE SET NULL,
    sender_type     TEXT NOT NULL CHECK (sender_type IN ('visitor', 'agent')),
    sender_id       TEXT NOT NULL,
    body            TEXT NOT NULL,
    read_at         TIMESTAMPTZ,
    -- Bridge back to Velocity CRM (set by .NET after processing)
    crm_activity_id TEXT,
    crm_contact_id  TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS messages_user_idx
    ON portfolio.messages (id_user, created_at DESC);

CREATE INDEX IF NOT EXISTS messages_saved_entry_idx
    ON portfolio.messages (id_saved_entry)
    WHERE id_saved_entry IS NOT NULL;

CREATE INDEX IF NOT EXISTS messages_unread_agent_idx
    ON portfolio.messages (id_client, id_website, created_at DESC)
    WHERE sender_type = 'visitor' AND read_at IS NULL;

-- NOTIFY trigger: Fastify SSE bus listens on 'portfolio_events' channel.
-- Fires on every new message so real-time delivery works without polling.
CREATE OR REPLACE FUNCTION portfolio.notify_new_message()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_notify(
        'portfolio_events',
        json_build_object(
            'event',       'new_message',
            'messageId',   NEW.id,
            'idClient',    NEW.id_client,
            'idWebsite',   NEW.id_website,
            'idUser',      NEW.id_user,
            'idSavedEntry',NEW.id_saved_entry,
            'senderType',  NEW.sender_type,
            'senderId',    NEW.sender_id,
            'body',        left(NEW.body, 200),
            'createdAt',   NEW.created_at
        )::text
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_new_message ON portfolio.messages;
CREATE TRIGGER on_new_message
    AFTER INSERT ON portfolio.messages
    FOR EACH ROW EXECUTE FUNCTION portfolio.notify_new_message();

INSERT INTO schema_migrations (version) VALUES ('0003') ON CONFLICT DO NOTHING;

COMMIT;
