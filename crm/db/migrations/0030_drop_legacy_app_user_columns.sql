-- 0030_drop_legacy_app_user_columns.sql
-- Remove legacy identity columns from public.app_user that are no longer
-- referenced by any Velocity code path.
--
-- Dropped:
--   external_id   — legacy string key; never emitted in JWT; never used by any controller
--   record_type   — legacy numeric role code; replaced by app_user.role (migration 0027)
--   role_id       — legacy foreign key to a roles table; never emitted in JWT
--   role_name     — legacy role label (e.g. 'mls-coordinator'); replaced by platform.staff
--
-- NOT dropped here (still needed for legacy admin API JWT interop):
--   id_app_user, authentication_token, id_app_user_context chain (credentials.user_id)
--   id_website, id_account_group, id_account, id_agent, account_hierarchy
--   (ListingsController / LocationController rewrite pending — see Phase 3)

BEGIN;

ALTER TABLE public.app_user DROP COLUMN IF EXISTS external_id;
ALTER TABLE public.app_user DROP COLUMN IF EXISTS record_type;
ALTER TABLE public.app_user DROP COLUMN IF EXISTS role_id;
ALTER TABLE public.app_user DROP COLUMN IF EXISTS role_name;

COMMIT;
