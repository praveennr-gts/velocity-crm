-- 0013_impersonate_tokens.sql
-- One-time admin impersonation tokens. Admin creates a token for a target agent;
-- the target (or admin) redeems it once to start a session as that agent.
-- The resulting JWT carries an impersonated_by claim for audit purposes.

CREATE TABLE IF NOT EXISTS auth.impersonate_tokens (
    id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    target_agent_id  uuid        NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
    created_by       uuid        NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
    token_hash       text        NOT NULL UNIQUE,
    expires_at       timestamptz NOT NULL,
    used_at          timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_impersonate_tokens_target
    ON auth.impersonate_tokens (target_agent_id) WHERE used_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_impersonate_tokens_hash
    ON auth.impersonate_tokens (token_hash) WHERE used_at IS NULL;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0013_impersonate_tokens', now(), 'Admin one-time impersonation tokens')
ON CONFLICT (version) DO NOTHING;
