-- 0032_appuser_restructure.sql
--
-- Restructures the user identity model to properly mirror the legacy system.
--
-- Before: public.agents — one row per user, all context/account fields flat.
--         public.app_user_contexts — exists from migration 0025, uses user_id FK
-- After:  public.app_user          — core identity (IdAppUser, AuthenticationToken)
--         public.app_user_contexts — user_id renamed → app_user_id; missing columns added
--         public.app_user_context_roles — context → role junction (new)
--
-- NOTE: app_user_contexts already exists from migration 0025 with column user_id.
--       This migration alters it in-place rather than recreating it.
--       All FK constraints from app_user_contexts.user_id to agents(id) are automatically
--       retargeted to app_user(id) when agents is renamed, then the column is renamed.

BEGIN;

-- ── 1. Rename agents → app_user ─────────────────────────────────────────────
--    All FK constraints (including app_user_contexts.user_id) auto-retarget.

ALTER TABLE public.agents RENAME TO app_user;

-- ── 2. Rename id_agent_legacy → id_agent ────────────────────────────────────

ALTER TABLE public.app_user RENAME COLUMN id_agent_legacy TO id_agent;
DROP INDEX IF EXISTS idx_agents_id_agent_legacy;

-- ── 3. Add IdAppUser — legacy integer identity ───────────────────────────────

ALTER TABLE public.app_user
    ADD COLUMN IF NOT EXISTS id_app_user INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_user_id_app_user
    ON public.app_user (id_app_user)
    WHERE id_app_user IS NOT NULL;

-- ── 4. Add AuthenticationToken — stable per-user UUID ───────────────────────

ALTER TABLE public.app_user
    ADD COLUMN IF NOT EXISTS authentication_token UUID DEFAULT gen_random_uuid();

UPDATE public.app_user
    SET authentication_token = gen_random_uuid()
    WHERE authentication_token IS NULL;

ALTER TABLE public.app_user
    ALTER COLUMN authentication_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_user_authentication_token
    ON public.app_user (authentication_token);

CREATE INDEX IF NOT EXISTS idx_app_user_id_agent
    ON public.app_user (id_agent)
    WHERE id_agent IS NOT NULL;

-- ── 5. Rename agent_id → app_user_id in auth tables ─────────────────────────

ALTER TABLE auth.credentials         RENAME COLUMN agent_id        TO app_user_id;
ALTER TABLE auth.refresh_tokens      RENAME COLUMN agent_id        TO app_user_id;
ALTER TABLE auth.password_reset_tokens RENAME COLUMN agent_id      TO app_user_id;
ALTER TABLE auth.impersonate_tokens  RENAME COLUMN created_by      TO created_by_app_user_id;
ALTER TABLE auth.impersonate_tokens  RENAME COLUMN target_agent_id TO target_app_user_id;
ALTER TABLE auth.invite_tokens       RENAME COLUMN agent_id        TO app_user_id;

-- ── 6. Update app_user_contexts (already exists from migration 0025) ─────────
--    Rename user_id → app_user_id. PostgreSQL automatically updates the FK
--    constraint that was targeting agents(id) (now app_user(id)).

ALTER TABLE public.app_user_contexts RENAME COLUMN user_id TO app_user_id;

-- Add columns that didn't exist in the 0025 schema
ALTER TABLE public.app_user_contexts ADD COLUMN IF NOT EXISTS id_app_user_context INTEGER UNIQUE;
ALTER TABLE public.app_user_contexts ADD COLUMN IF NOT EXISTS id_website          INTEGER;

-- Indexes (idempotent)
CREATE INDEX IF NOT EXISTS idx_app_user_contexts_app_user_id
    ON public.app_user_contexts (app_user_id);

CREATE INDEX IF NOT EXISTS idx_app_user_contexts_id_app_user_context
    ON public.app_user_contexts (id_app_user_context)
    WHERE id_app_user_context IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_app_user_contexts_id_website
    ON public.app_user_contexts (id_website)
    WHERE id_website IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_app_user_contexts_id_account_group
    ON public.app_user_contexts (id_account_group)
    WHERE id_account_group IS NOT NULL;

-- Trigger (drop first so CREATE is idempotent)
DROP TRIGGER IF EXISTS app_user_contexts_set_updated_at ON public.app_user_contexts;
CREATE TRIGGER app_user_contexts_set_updated_at
    BEFORE UPDATE ON public.app_user_contexts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 7. Update app_user_context_roles (already exists from migration 0025) ────
--    Rename user_context_id → app_user_context_id.

ALTER TABLE public.app_user_context_roles RENAME COLUMN user_context_id TO app_user_context_id;

-- Table already exists — CREATE TABLE IF NOT EXISTS is a no-op, kept for reference.
CREATE TABLE IF NOT EXISTS public.app_user_context_roles (
    app_user_context_id UUID        NOT NULL REFERENCES public.app_user_contexts(id) ON DELETE CASCADE,
    role_id             INTEGER     NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (app_user_context_id, role_id)
);

-- ── 8. Migrate existing role assignments ─────────────────────────────────────

INSERT INTO public.app_user_context_roles (app_user_context_id, role_id)
SELECT auc.id, au.role_id
FROM public.app_user_contexts auc
JOIN public.app_user au ON au.id = auc.app_user_id
WHERE au.role_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- ── 9. Record migration ──────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
    '0032_appuser_restructure',
    now(),
    'Rename agents→app_user; add id_app_user+authentication_token; restructure app_user_contexts'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
