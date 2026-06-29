-- 0035_fix_owner_mls_permission.sql
-- Remove manage-mls-action-button from the 'owner' role.
--
-- Migration 0034 seeded both owner and admin with manage-mls-action-button
-- based on the old dual-check pattern in TopNav.tsx. CLM-19646 replaced that
-- check with useHasPermission(), which means any role with this permission gets
-- locked into the MLS-coordinator-only nav. owner is a regular broker account
-- and must NOT have this permission — only admin (mls_coordinator) should.
--
-- CLM-19646 — MLS Coordinator Role Cleanup.

BEGIN;

DELETE FROM public.role_permissions
WHERE role = 'owner'
  AND permission_id = (
      SELECT id FROM public.permissions WHERE key = 'manage-mls-action-button'
  );

COMMIT;
