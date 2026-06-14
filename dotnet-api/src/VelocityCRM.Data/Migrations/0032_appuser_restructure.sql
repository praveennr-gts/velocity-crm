-- 0032_appuser_restructure.sql
--
-- Restructures the user identity model to properly mirror the legacy system.
--
-- Before: public.agents — one row per user, all context/account fields flat.
-- After:  public.app_user          — core identity (IdAppUser, AuthenticationToken)
--         public.app_user_contexts — one row per user-per-account-per-role (IdAppUserContext)
--         public.app_user_context_roles — context → role junction
--
-- Why:
--   A user is not always an agent. The same person can be agent in one office,
--   admin in another, broker somewhere else. Legacy AppUser_Contexts models this
--   correctly. Velocity needs the same structure so that:
--     - IdAppUser + AuthenticationToken flow to legacy microservices (file upload, SSO)
--     - IdAppUserContext flows to admin API + DX service for scoped calls
--     - Multi-context login (switch role/account) works without multiple accounts
--
-- PostgreSQL automatically updates all FK references when a table is renamed,
-- so the 34 child tables referencing agents(id) remain intact after the rename.

BEGIN;

-- ── 1. Rename agents → app_user ─────────────────────────────────────────────
--    All FK constraints pointing at agents(id) are automatically retargeted.

ALTER TABLE public.agents RENAME TO app_user;

-- ── 2. Rename id_agent_legacy → id_agent ────────────────────────────────────
--    Drop the "legacy" qualifier — it IS the IdAgent, no need to distinguish.

ALTER TABLE public.app_user RENAME COLUMN id_agent_legacy TO id_agent;

-- Drop old index; recreate with correct name below.
DROP INDEX IF EXISTS idx_agents_id_agent_legacy;

-- ── 3. Add IdAppUser — legacy integer identity ───────────────────────────────
--    Required by: file service, admin API, all legacy SPs that take @IdAppUser.
--    Null for Velocity-native users until assigned via admin API on registration.

ALTER TABLE public.app_user
    ADD COLUMN IF NOT EXISTS id_app_user INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_user_id_app_user
    ON public.app_user (id_app_user)
    WHERE id_app_user IS NOT NULL;

-- ── 4. Add AuthenticationToken — stable per-user UUID ───────────────────────
--    This is AppUser.AuthenticationToken from legacy: a permanent GUID generated
--    at user creation, used for:
--      - File upload service auth (token param)
--      - Impersonation links (/impersonate.aspx?token=...)
--      - SSO lookups (usp_Utility_GetSSOMetaDataByAuthenticationToken)
--      - Internal audit trail (which user's token appears in service logs)
--    Migrated users get this value synced from legacy AppUser.AuthenticationToken.
--    New Velocity-native users get a fresh UUID.

ALTER TABLE public.app_user
    ADD COLUMN IF NOT EXISTS authentication_token UUID DEFAULT gen_random_uuid();

UPDATE public.app_user
    SET authentication_token = gen_random_uuid()
    WHERE authentication_token IS NULL;

ALTER TABLE public.app_user
    ALTER COLUMN authentication_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_user_authentication_token
    ON public.app_user (authentication_token);

-- Recreate renamed indexes
CREATE INDEX IF NOT EXISTS idx_app_user_id_agent
    ON public.app_user (id_agent)
    WHERE id_agent IS NOT NULL;

-- ── 5. Rename agent_id → app_user_id in auth tables ─────────────────────────
--    Column rename; FK target (app_user.id) is unchanged.

ALTER TABLE auth.credentials         RENAME COLUMN agent_id TO app_user_id;
ALTER TABLE auth.refresh_tokens      RENAME COLUMN agent_id TO app_user_id;
ALTER TABLE auth.password_reset_tokens RENAME COLUMN agent_id TO app_user_id;
ALTER TABLE auth.impersonate_tokens  RENAME COLUMN created_by      TO created_by_app_user_id;
ALTER TABLE auth.impersonate_tokens  RENAME COLUMN target_agent_id TO target_app_user_id;
ALTER TABLE auth.invite_tokens       RENAME COLUMN agent_id        TO app_user_id;

-- ── 6. Create app_user_contexts ──────────────────────────────────────────────
--    One row per user-per-account-per-role. Mirrors legacy AppUser_Contexts.
--    The active context determines which IdAccountGroup/IdAccount/IdWebsite
--    flows into DX service and admin API calls during a session.

CREATE TABLE IF NOT EXISTS public.app_user_contexts (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    id_app_user_context INTEGER     UNIQUE,          -- IdAppUserContext from legacy
    app_user_id         UUID        NOT NULL REFERENCES public.app_user(id) ON DELETE CASCADE,
    id_account_group    INTEGER,                     -- IdAccountGroup → DX service, admin API
    id_account          INTEGER,                     -- IdAccount → office-level scope
    id_agent            TEXT,                        -- IdAgent string key → affinity/DX agent lookup
    id_website          INTEGER,                     -- IdWebsite → ES alias, DX context
    record_type         SMALLINT    NOT NULL DEFAULT 2,  -- 2=Agent  3=Admin/Broker
    name                TEXT        NOT NULL DEFAULT '',
    is_default          BOOLEAN     NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN     NOT NULL DEFAULT FALSE,
    account_hierarchy   TEXT,                        -- slash-delimited path, e.g. "170/165/2/169/82268"
    dashboard           TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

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

CREATE TRIGGER app_user_contexts_set_updated_at
    BEFORE UPDATE ON public.app_user_contexts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 7. Migrate existing context data ─────────────────────────────────────────
--    Each existing app_user row gets one default active context, seeded from
--    the flat account/context fields that were stored directly on agents.

INSERT INTO public.app_user_contexts (
    app_user_id,
    id_account_group,
    id_account,
    id_agent,
    id_website,
    record_type,
    name,
    is_default,
    is_active,
    account_hierarchy
)
SELECT
    id,
    id_account_group,
    id_account,
    id_agent,
    id_website,
    COALESCE(record_type, 2),
    COALESCE(role_name, ''),
    TRUE,
    TRUE,
    account_hierarchy
FROM public.app_user;

-- ── 8. Create app_user_context_roles ─────────────────────────────────────────
--    Junction table: one context → one or more roles.
--    Mirrors legacy AppUser_Context_Roles.

CREATE TABLE IF NOT EXISTS public.app_user_context_roles (
    app_user_context_id UUID        NOT NULL REFERENCES public.app_user_contexts(id) ON DELETE CASCADE,
    role_id             INTEGER     NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (app_user_context_id, role_id)
);

-- ── 9. Migrate existing role assignments ─────────────────────────────────────
--    app_user.role_id (single role, flat) → app_user_context_roles (proper junction).

INSERT INTO public.app_user_context_roles (app_user_context_id, role_id)
SELECT auc.id, au.role_id
FROM public.app_user_contexts auc
JOIN public.app_user au ON au.id = auc.app_user_id
WHERE au.role_id IS NOT NULL;

-- ── 10. Note on deferred cleanup ─────────────────────────────────────────────
--    The following columns on app_user are now redundant (data is in contexts):
--      id_account_group, id_account, id_agent, id_website, account_hierarchy,
--      record_type, role_id, role_name
--    They are retained here to avoid breaking existing C# queries during transition.
--    Remove them in a follow-up migration once all repository code is updated.

-- ── 11. Record migration ──────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
    '0032_appuser_restructure',
    now(),
    'Rename agents→app_user; add id_app_user+authentication_token; create app_user_contexts+app_user_context_roles'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
