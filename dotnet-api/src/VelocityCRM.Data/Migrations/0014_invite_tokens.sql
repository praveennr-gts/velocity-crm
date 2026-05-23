-- 0014_invite_tokens.sql
-- Invite tokens let admins onboard new agents. Admin calls POST /api/auth/invite;
-- the agent receives an email with a set-password link. Token is single-use, 7-day expiry.

CREATE TABLE IF NOT EXISTS auth.invite_tokens (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id    uuid        NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
    token_hash  text        NOT NULL UNIQUE,
    expires_at  timestamptz NOT NULL,
    used_at     timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invite_tokens_agent
    ON auth.invite_tokens (agent_id) WHERE used_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_invite_tokens_hash
    ON auth.invite_tokens (token_hash) WHERE used_at IS NULL;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0014_invite_tokens', now(), 'Agent invite tokens for initial password setup')
ON CONFLICT (version) DO NOTHING;
