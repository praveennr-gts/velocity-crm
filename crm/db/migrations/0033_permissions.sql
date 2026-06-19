-- 0033_permissions.sql
-- Creates the permissions reference table and seeds all permission keys
-- currently in active use across the velocity-nextjs codebase.
--
-- This is the first migration in the CLM-19638 Permission System epic.
-- CLM-19640 will add the role_permissions junction table.
--
-- Design notes:
-- * permissions is a global (system-wide) reference table — no org_id.
--   Tenants get permissions via roles (role_permissions junction).
-- * append-only reference data — no updated_at / trigger needed.
-- * On conflict is idempotent — safe to re-run.

BEGIN;

CREATE TABLE IF NOT EXISTS public.permissions (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    key         TEXT        NOT NULL,
    description TEXT        NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_permissions_key UNIQUE (key)
);

COMMENT ON TABLE public.permissions IS
    'System-wide permission keys. Grants are linked via role_permissions (CLM-19640).';
COMMENT ON COLUMN public.permissions.key IS
    'Kebab-case permission slug — matches the string checked by isUserAuthorized() in velocity-nextjs.';

-- ── Seed: all hardcoded permission keys from velocity-nextjs audit ────────────
-- Source files audited:
--   components/mlsintegration/render.tsx → checkUserPermission("manage-mls-action-button")

INSERT INTO public.permissions (key, description) VALUES
    ('manage-mls-action-button', 'Access to MLS coordinator action buttons in the MLS integration panel')
ON CONFLICT (key) DO NOTHING;

COMMIT;
