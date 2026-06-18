-- 0035_invite_audit_and_email_fix.sql
--
-- Three related schema fixes:
--
--   1. Drop the case-sensitive UNIQUE constraint on app_user.email (inherited from
--      the original agents table as uq_agents_email) and replace it with a
--      case-insensitive functional unique index.
--
--   2. Add credentials.user_id — the bridge column that joins auth.credentials
--      to public.app_users (the legacy profile mirror). Required for the
--      app_user_contexts LEFT JOIN in CredentialRepository.SelectJoin, which
--      pulls id_app_user_context for JWT claims. Migration 0033 populated this
--      column for existing rows; this migration ensures new invite-redeemed
--      accounts get it wired at redeem time by adding the column idempotently
--      and indexing it.
--
--   3. Add audit columns to auth.invite_tokens (CLM-19655):
--      invited_by, org_id, role, email — for full invite provenance without
--      joining back to app_user on every audit query.

BEGIN;

-- ── 1. Case-insensitive email uniqueness on app_user ─────────────────────────

ALTER TABLE public.app_user DROP CONSTRAINT IF EXISTS uq_agents_email;

CREATE UNIQUE INDEX IF NOT EXISTS uq_app_user_email
    ON public.app_user (lower(email));

-- ── 2. credentials.user_id — bridge to legacy profile mirror ─────────────────

ALTER TABLE auth.credentials
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.app_users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_credentials_user_id
    ON auth.credentials (user_id)
    WHERE user_id IS NOT NULL;

-- Backfill any rows that 0033 missed (e.g. accounts created between 0033 and this migration)
UPDATE auth.credentials c
SET user_id = (
    SELECT u.id
    FROM   public.app_users u
    WHERE  lower(u.email) = lower(c.email)
    ORDER  BY u.created_at ASC
    LIMIT  1
)
WHERE c.user_id IS NULL
  AND EXISTS (
      SELECT 1 FROM public.app_users u WHERE lower(u.email) = lower(c.email)
  );

-- ── 3. Invite token audit columns (CLM-19655) ────────────────────────────────

ALTER TABLE auth.invite_tokens
    ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES public.app_user(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS org_id     UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS role       TEXT,
    ADD COLUMN IF NOT EXISTS email      TEXT;

CREATE INDEX IF NOT EXISTS idx_invite_tokens_org
    ON auth.invite_tokens (org_id)
    WHERE org_id IS NOT NULL AND used_at IS NULL;

-- ── 4. Record migration ───────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
    '0035_invite_audit_and_email_fix',
    now(),
    'Drop uq_agents_email + add case-insensitive index; add credentials.user_id; add invited_by/org_id/role/email to invite_tokens'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
