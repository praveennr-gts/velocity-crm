-- Add fields required for the BWS self-registration flow to public.app_user.
-- All columns are nullable or carry safe defaults so every existing row is
-- unaffected and no backfill is required.
--
-- status:
--   'active'               = normal, fully active account.
--   'pending_verification' = registered but email not yet verified (BWS only).
--   'suspended'            = account suspended by admin.
--   'invited'              = invited via invite token; has not accepted yet.
--   Default is 'active' so all existing users remain active with no data change.
--   The verification gate only applies to 'registered' org users — 'direct' client
--   users are pre-verified through the onboarding process and always bypass it.
--
-- email_verified_at: complements auth.credentials.email_verified (boolean) with a
--   precise timestamp of when verification occurred. NULL = not yet verified.
--
-- tos_accepted_at: timestamp of Terms of Service acceptance at registration.
--   NULL for direct-client users who were onboarded before this field existed.
--
-- last_login_at: updated on every successful authentication. Enables inactive
--   account detection and future session-expiry policy enforcement.

ALTER TABLE public.app_user
  ADD COLUMN IF NOT EXISTS phone             VARCHAR(30)  NULL,
  ADD COLUMN IF NOT EXISTS status            TEXT         NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ  NULL,
  ADD COLUMN IF NOT EXISTS tos_accepted_at   TIMESTAMPTZ  NULL,
  ADD COLUMN IF NOT EXISTS last_login_at     TIMESTAMPTZ  NULL;

ALTER TABLE public.app_user
  ADD CONSTRAINT chk_app_user_status
    CHECK (status IN ('active', 'pending_verification', 'suspended', 'invited'));

-- Unique email per org, case-insensitive, excluding soft-deleted rows.
-- Prevents duplicate registrations for the same email within the same tenant.
-- A partial unique index (not a UNIQUE constraint) is required to support
-- the lower() expression and the deleted_at exclusion.
CREATE UNIQUE INDEX IF NOT EXISTS uq_app_user_org_lower_email
  ON public.app_user (org_id, lower(email))
  WHERE deleted_at IS NULL;
