-- 0034_role_permissions.sql
-- Junction table: maps system roles to permissions.
--
-- Roles are stored as TEXT enum values on app_user.role (owner|admin|manager|agent)
-- rather than a separate roles table, so this table carries a CHECK constraint
-- instead of a foreign key for the role column.
--
-- CLM-19640 — Permission System epic (CLM-19638).
-- Depends on: 0033_permissions.sql (permissions table).

BEGIN;

CREATE TABLE IF NOT EXISTS public.role_permissions (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    role           TEXT        NOT NULL,
    permission_id  UUID        NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_role_permissions_role_perm UNIQUE (role, permission_id),
    CONSTRAINT chk_role_permissions_role
        CHECK (role IN ('owner', 'admin', 'manager', 'agent'))
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role
    ON public.role_permissions (role);

CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id
    ON public.role_permissions (permission_id);

COMMENT ON TABLE public.role_permissions IS
    'Maps role enum values (owner|admin|manager|agent) to system permissions. '
    'Grant lookup: SELECT p.key FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role = $role.';
COMMENT ON COLUMN public.role_permissions.role IS
    'Role enum value — mirrors the CHECK constraint on public.app_user.role.';

-- ── Seed: initial role→permission mapping based on existing behaviour ─────────
-- manage-mls-action-button is currently guarded by:
--   checkUserPermission("manage-mls-action-button") || platformRole === "mls_coordinator"
-- mls_coordinator maps to admin (migration 0027 backfill).
-- owner inherits all admin capabilities by convention.

INSERT INTO public.role_permissions (role, permission_id)
SELECT r.role, p.id
FROM (VALUES ('owner'), ('admin')) AS r(role)
CROSS JOIN public.permissions p
WHERE p.key = 'manage-mls-action-button'
ON CONFLICT (role, permission_id) DO NOTHING;

COMMIT;
