-- 0029_platform_staff.sql
-- Platform-level identity: Gabriels staff who have cross-org access.
-- Separate from the org-scoped owner|admin|manager|agent hierarchy.
--
-- Two roles:
--   mls_coordinator — MLS agreements + MLS status updates for clients only.
--   platform_admin  — Full cross-org management of all clients and agents.
--
-- All cross-org actions are written to platform.staff_access_log for audit.

BEGIN;

CREATE SCHEMA IF NOT EXISTS platform;

-- One row per Gabriels staff member with platform access.
-- Regular org users have no row here; their JWT carries no platform_role claim.
CREATE TABLE IF NOT EXISTS platform.staff (
    id              UUID        NOT NULL DEFAULT gen_random_uuid(),
    app_user_id     UUID        NOT NULL,
    platform_role   TEXT        NOT NULL,
    can_impersonate BOOLEAN     NOT NULL DEFAULT false,
    is_active       BOOLEAN     NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT platform_staff_pkey          PRIMARY KEY (id),
    CONSTRAINT uq_platform_staff_app_user   UNIQUE (app_user_id),
    CONSTRAINT fk_platform_staff_app_user   FOREIGN KEY (app_user_id)
                                              REFERENCES public.app_user(id) ON DELETE RESTRICT,
    CONSTRAINT chk_platform_staff_role      CHECK (platform_role IN ('mls_coordinator', 'platform_admin'))
);

CREATE INDEX IF NOT EXISTS idx_platform_staff_app_user_id
    ON platform.staff (app_user_id)
    WHERE is_active = true;

CREATE TRIGGER trg_platform_staff_updated_at
    BEFORE UPDATE ON platform.staff
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Full audit trail: every time a platform staff member touches a customer org's data.
-- target_org_id = NULL means a platform-wide action (e.g. listing all orgs).
CREATE TABLE IF NOT EXISTS platform.staff_access_log (
    id              UUID        NOT NULL DEFAULT gen_random_uuid(),
    staff_id        UUID        NOT NULL,
    target_org_id   UUID        NULL,
    action          TEXT        NOT NULL,
    reason          TEXT        NULL,
    ip_address      TEXT        NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT platform_staff_access_log_pkey   PRIMARY KEY (id),
    CONSTRAINT fk_access_log_staff              FOREIGN KEY (staff_id)
                                                  REFERENCES platform.staff(id) ON DELETE RESTRICT,
    CONSTRAINT fk_access_log_org                FOREIGN KEY (target_org_id)
                                                  REFERENCES public.organizations(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_staff_access_log_staff_id
    ON platform.staff_access_log (staff_id);

CREATE INDEX IF NOT EXISTS idx_platform_staff_access_log_org_id
    ON platform.staff_access_log (target_org_id)
    WHERE target_org_id IS NOT NULL;

-- Seed: register the MLS coordinator account as platform staff.
-- No-op if the app_user row does not exist in this environment.
INSERT INTO platform.staff (app_user_id, platform_role, can_impersonate)
SELECT a.id, 'mls_coordinator', false
FROM   public.app_user a
WHERE  lower(a.email) = 'mlscoordinator@gabriels.net'
  AND  a.deleted_at IS NULL
ON CONFLICT (app_user_id) DO NOTHING;

COMMIT;
