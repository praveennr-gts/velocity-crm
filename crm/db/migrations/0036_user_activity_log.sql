-- 0036_user_activity_log.sql
-- Append-only audit trail for user actions in the CRM.
-- Rows are immutable: a trigger raises an exception on any UPDATE or DELETE.
--
-- Design notes:
-- * id_context FK: interpreted as org_id (tenant scope for the action).
-- * id_target is nullable UUID: the resource acted on (contact, listing, user, etc.).
--   target_type is the discriminator string (e.g. 'contact', 'user', 'listing').
-- * metadata JSONB: open-ended context (before/after state, filter params, etc.).
-- * No updated_at — rows are write-once by design.
-- * Immutability enforced via BEFORE UPDATE OR DELETE trigger.
--
-- CLM-19670 — Audit Trail epic (CLM-19669).

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_activity_log (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id      UUID        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    id_actor    UUID        NOT NULL REFERENCES public.app_user(id) ON DELETE CASCADE,
    action      TEXT        NOT NULL,
    id_target   UUID,
    target_type TEXT,
    metadata    JSONB       NOT NULL DEFAULT '{}',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT chk_user_activity_log_action      CHECK (action <> ''),
    CONSTRAINT chk_user_activity_log_target_pair CHECK (
        (id_target IS NULL AND target_type IS NULL) OR
        (id_target IS NOT NULL AND target_type IS NOT NULL)
    )
);

-- ── Indexes ────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_user_activity_log_actor
    ON public.user_activity_log (id_actor, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_activity_log_target
    ON public.user_activity_log (id_target, created_at DESC)
    WHERE id_target IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_activity_log_org_created
    ON public.user_activity_log (org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_activity_log_action
    ON public.user_activity_log (org_id, action, created_at DESC);

-- ── Immutability trigger ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.prevent_activity_log_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'user_activity_log rows are immutable — insert only';
END;
$$;

CREATE TRIGGER trg_user_activity_log_immutable
    BEFORE UPDATE OR DELETE ON public.user_activity_log
    FOR EACH ROW EXECUTE FUNCTION public.prevent_activity_log_mutation();

-- ── Comments ───────────────────────────────────────────────────────────────────

COMMENT ON TABLE public.user_activity_log IS
    'Append-only audit log. UPDATE and DELETE are rejected by trigger.';
COMMENT ON COLUMN public.user_activity_log.org_id IS
    'Tenant scope for the action (id_context in ticket scope).';
COMMENT ON COLUMN public.user_activity_log.id_actor IS
    'The app_user who performed the action.';
COMMENT ON COLUMN public.user_activity_log.action IS
    'Action type slug, e.g. contact.created, user.login, listing.viewed.';
COMMENT ON COLUMN public.user_activity_log.id_target IS
    'UUID of the resource acted on. NULL for non-resource actions (e.g. login).';
COMMENT ON COLUMN public.user_activity_log.target_type IS
    'Discriminator for id_target: contact | user | listing | deal | etc.';
COMMENT ON COLUMN public.user_activity_log.metadata IS
    'Open-ended JSONB context: before/after state, filter params, IP, etc.';

COMMIT;
