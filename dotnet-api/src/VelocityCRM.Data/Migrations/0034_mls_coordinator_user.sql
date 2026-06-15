-- 0034_mls_coordinator_user.sql
-- Creates the global-admin organisation and the mls-coordinator user.
-- This user spans all websites; they have no id_website of their own.
-- Temp password: MlsCoord@2026  (must be changed on first login)
--
-- Two user tables:
--   public.app_user  — auth entity (renamed from agents); auth.credentials.app_user_id → app_user.id
--   public.app_users — profile mirror (legacy); app_user_contexts.app_user_id → app_users.id
--                      auth.credentials.user_id → app_users.id
-- Both rows use the same UUID so lookups stay consistent.

BEGIN;

-- ── 1. Global-admin organisation ────────────────────────────────────────────
-- No id_website, no ES config — this org exists only to house cross-tenant
-- admin accounts such as the mls-coordinator.
INSERT INTO public.organizations (id, name, external_id, created_at, updated_at)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'Gabriels Global Admin',
    'global-admin',
    now(),
    now()
)
ON CONFLICT (id) DO NOTHING;

-- ── 2. app_user (auth entity) ────────────────────────────────────────────────
-- role_name drives nav filtering and cross-tenant access on the frontend.
-- id_website / id_account_group are intentionally NULL — coordinator manages
-- all websites, not just one.
INSERT INTO public.app_user (
    id,
    email,
    name,
    first_name,
    last_name,
    org_id,
    role_name,
    role_id,
    record_type,
    crm_enabled,
    authorize_login_as,
    authentication_token,
    created_at,
    updated_at
) VALUES (
    'b0000000-0000-0000-0000-000000000001',
    'mlscoordinator@gabriels.net',
    'MLS Coordinator',
    'MLS',
    'Coordinator',
    'a0000000-0000-0000-0000-000000000001',
    'mls-coordinator',
    100,
    1,
    true,
    false,
    gen_random_uuid(),
    now(),
    now()
)
ON CONFLICT (id) DO NOTHING;

-- ── 3. app_users (profile mirror) ───────────────────────────────────────────
-- app_user_contexts.app_user_id → app_users.id (FK)
-- auth.credentials.user_id → app_users.id (JOIN used to resolve context)
INSERT INTO public.app_users (
    id,
    email,
    first_name,
    last_name,
    crm_enabled,
    created_at,
    updated_at
) VALUES (
    'b0000000-0000-0000-0000-000000000001',
    'mlscoordinator@gabriels.net',
    'MLS',
    'Coordinator',
    true,
    now(),
    now()
)
ON CONFLICT (id) DO NOTHING;

-- ── 4. auth.credentials ──────────────────────────────────────────────────────
-- Password hash for MlsCoord@2026 (bcrypt, work factor 12).
-- user_id links to app_users (profile mirror) for context resolution.
INSERT INTO auth.credentials (
    id,
    app_user_id,
    user_id,
    email,
    password_hash,
    email_verified,
    active,
    created_at,
    updated_at
) VALUES (
    gen_random_uuid(),
    'b0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'mlscoordinator@gabriels.net',
    '$2b$12$s0/sZjMV/iq31SYBP1/QteMWnj49E0dnPoomOEFkFMJdyeW4KKNJe',
    true,
    true,
    now(),
    now()
)
ON CONFLICT (app_user_id) DO NOTHING;

-- ── 5. app_user_contexts ─────────────────────────────────────────────────────
-- One default context for the coordinator.
-- id_website / id_agent are NULL — no site affinity.
-- id_account_group / id_account use sentinel 0 (NOT NULL in legacy schema).
INSERT INTO public.app_user_contexts (
    id,
    app_user_id,
    name,
    is_default,
    is_active,
    record_type,
    id_account_group,
    id_account,
    created_at,
    updated_at
) VALUES (
    'c0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'MLS Coordinator',
    true,
    true,
    1,
    0,
    0,
    now(),
    now()
)
ON CONFLICT (id) DO NOTHING;

-- ── schema_migrations ────────────────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, description)
VALUES ('0034', 'Add global-admin org and mls-coordinator user')
ON CONFLICT (version) DO NOTHING;

COMMIT;
