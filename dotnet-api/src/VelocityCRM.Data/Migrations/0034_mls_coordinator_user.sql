-- 0034_mls_coordinator_user.sql
-- Creates the global-admin organisation and the mls-coordinator user.
-- This user spans all websites; they have no id_website of their own.
-- Temp password set at provisioning time (must be changed on first login).
--
-- Updated to match schema post-0030:
--   role_name / role_id / record_type dropped from app_user (migration 0030)
--   role TEXT column added to app_user (migration 0027)
--   Platform role stored in platform.staff (migration 0029)

BEGIN;

-- ── 1. Global-admin organisation ────────────────────────────────────────────
-- No id_website, no ES config — exists only to house cross-tenant admin accounts.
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
-- id_website / id_account_group intentionally NULL — coordinator manages all sites.
INSERT INTO public.app_user (
    id,
    email,
    name,
    first_name,
    last_name,
    org_id,
    role,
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
    'admin',
    true,
    false,
    gen_random_uuid(),
    now(),
    now()
)
ON CONFLICT (id) DO NOTHING;

-- ── 3. platform.staff (MLS coordinator platform role) ───────────────────────
-- If 0029 already seeded this row (e.g. the user existed in app_user), this upsert
-- is a no-op on the role fields. Otherwise it creates the row now.
INSERT INTO platform.staff (app_user_id, platform_role, can_impersonate)
VALUES ('b0000000-0000-0000-0000-000000000001', 'mls_coordinator', false)
ON CONFLICT (app_user_id) DO UPDATE
    SET platform_role   = EXCLUDED.platform_role,
        can_impersonate = EXCLUDED.can_impersonate,
        is_active       = true;

-- ── 4. app_users (profile mirror) ───────────────────────────────────────────
-- app_user_contexts.app_user_id → app_users.id (FK)
-- auth.credentials.user_id → app_users.id (context resolution JOIN)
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

-- ── 5. auth.credentials ──────────────────────────────────────────────────────
-- Password hash: bcrypt, work factor 12.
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
    '$2b$12$0vcV1YZBEimrcbfyL9zUF.80jFUh2oLx1YuW0UtkZ72A8hgEoRWWu',
    true,
    true,
    now(),
    now()
)
ON CONFLICT (app_user_id) DO NOTHING;

-- ── 6. app_user_contexts ─────────────────────────────────────────────────────
-- One default context for the coordinator.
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
