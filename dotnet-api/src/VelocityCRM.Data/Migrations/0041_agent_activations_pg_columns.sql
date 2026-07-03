-- CLM-19781: Add missing columns to website_studio.agent_activations so the
-- AgentWebsite config + activation flow can be fully re-targeted from MSSQL to PG.
-- agent_activations already carries (id, app_user_id, org_id, is_active, created_at).
-- We add is_team, deactivated_at, and website_url to match the legacy
-- BrokerWebsite_AgentWebsiteCreatedLog + AppUser.AgentWebsiteUrl surface.
BEGIN;

ALTER TABLE website_studio.agent_activations
    ADD COLUMN IF NOT EXISTS is_team        BOOLEAN     NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS website_url    TEXT;

-- Enforce at most one activation record per (agent, org) so UPSERT is safe.
ALTER TABLE website_studio.agent_activations
    DROP CONSTRAINT IF EXISTS uq_agent_activations_user_org;

ALTER TABLE website_studio.agent_activations
    ADD  CONSTRAINT uq_agent_activations_user_org
    UNIQUE (app_user_id, org_id);

INSERT INTO schema_migrations (version, description) VALUES ('0041', 'Add is_team, deactivated_at, website_url columns + unique constraint to agent_activations') ON CONFLICT DO NOTHING;

COMMIT;
