-- 0035_user_invitations.sql
-- User invitation records: full audit trail for org-scoped agent onboarding.
--
-- Design notes:
-- * id_role FK: the permission system uses TEXT enum roles (no separate roles table),
--   so role is stored as TEXT with a CHECK constraint matching app_user.role.
-- * id_context FK: interpreted as the target org context (org_id → organizations).
-- * token: stored as UUID (the actual invite value, used directly in magic-link URLs).
--   The .NET auth.invite_tokens table stores a hash; this table is the CRM-side
--   full invitation record with all audit context.
-- * invited_by: NULL allowed to support system-generated invitations.
--
-- CLM-19656 — User Invitation and Onboarding epic (CLM-19655).

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_invitations (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id      UUID        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    email       TEXT        NOT NULL,
    token       UUID        NOT NULL DEFAULT gen_random_uuid(),
    role        TEXT        NOT NULL DEFAULT 'agent',
    invited_by  UUID        REFERENCES public.app_user(id) ON DELETE SET NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_user_invitations_token     UNIQUE (token),
    CONSTRAINT chk_user_invitations_role     CHECK (role IN ('owner', 'admin', 'manager', 'agent')),
    CONSTRAINT chk_user_invitations_email    CHECK (email <> '')
);

CREATE INDEX IF NOT EXISTS idx_user_invitations_token
    ON public.user_invitations (token)
    WHERE used_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_invitations_org_id
    ON public.user_invitations (org_id);

CREATE INDEX IF NOT EXISTS idx_user_invitations_email_org
    ON public.user_invitations (lower(email), org_id)
    WHERE used_at IS NULL;

COMMENT ON TABLE public.user_invitations IS
    'Full audit record for CRM org invitations. Token is the magic-link UUID. '
    'used_at NULL = pending; NOT NULL = redeemed.';
COMMENT ON COLUMN public.user_invitations.org_id IS
    'Target org for the invitation (id_context in ticket scope).';
COMMENT ON COLUMN public.user_invitations.role IS
    'Role the invitee will have: owner|admin|manager|agent (id_role in ticket scope).';
COMMENT ON COLUMN public.user_invitations.token IS
    'UUID magic-link token used in the invitation URL.';

COMMIT;
