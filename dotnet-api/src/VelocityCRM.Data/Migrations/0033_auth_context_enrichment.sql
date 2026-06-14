-- 0033_auth_context_enrichment.sql
--
-- Wires the auth system to the profile + context tables so every JWT carries
-- correct legacy identity fields (IdAppUser, IdAppUserContext, etc.)
--
-- Changes:
--   1. Add legacy profile columns to app_users (mirrors what app_user has)
--   2. Set is_default=true for single-context users in app_user_contexts
--   3. Populate credentials.user_id → app_users (the bridge for context JOIN)
--   4. Index credentials.user_id for fast lookups
--   5. Populate app_users.org_id from context's account group

BEGIN;

-- ── 1. Add legacy identity columns to public.app_users ──────────────────────
--    app_user (auth entity) has these already; app_users (profile mirror)
--    gains them so future code can read either table uniformly.

ALTER TABLE public.app_users
    ADD COLUMN IF NOT EXISTS id_app_user          INTEGER,
    ADD COLUMN IF NOT EXISTS authentication_token  UUID,
    ADD COLUMN IF NOT EXISTS org_id               UUID REFERENCES public.organizations(id),
    ADD COLUMN IF NOT EXISTS crm_enabled           BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS deleted_at            TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_app_users_id_app_user
    ON public.app_users (id_app_user)
    WHERE id_app_user IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_app_users_org_id
    ON public.app_users (org_id)
    WHERE org_id IS NOT NULL;

-- ── 2. Mark default context for single-context users ────────────────────────
--    43,394 context rows exist; 40,160 users have exactly one. Set those as
--    default — they have no ambiguity. Multi-context users need CRM_Staging
--    data to determine IsDefault and are left with is_default=false for now.

UPDATE public.app_user_contexts
SET is_default = true
WHERE is_default = false
  AND app_user_id IN (
      SELECT app_user_id
      FROM public.app_user_contexts
      GROUP BY app_user_id
      HAVING count(*) = 1
  );

-- ── 3. Populate credentials.user_id → app_users for existing accounts ───────
--    credentials.app_user_id → app_user (auth entity, 3 test rows)
--    credentials.user_id → app_users (profile mirror, 1549+ real agents)
--    Matching is done by email. For duplicates the oldest row wins.

UPDATE auth.credentials c
SET user_id = (
    SELECT u.id
    FROM public.app_users u
    WHERE lower(u.email) = lower(c.email)
    ORDER BY u.created_at ASC
    LIMIT 1
)
WHERE c.user_id IS NULL
  AND EXISTS (
      SELECT 1 FROM public.app_users u WHERE lower(u.email) = lower(c.email)
  );

-- ── 4. Index credentials.user_id ────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_credentials_user_id
    ON auth.credentials (user_id)
    WHERE user_id IS NOT NULL;

-- ── 5. Populate app_users.org_id from matching context account group ─────────
--    Join the user's default context → organizations.id_account_group.
--    Organizations table already has id_account_group (set in earlier seeds).

UPDATE public.app_users u
SET org_id = o.id
FROM public.app_user_contexts ctx
JOIN public.organizations o ON o.id_account_group = ctx.id_account_group
WHERE ctx.app_user_id = u.id
  AND ctx.is_default = true
  AND u.org_id IS NULL
  AND o.id IS NOT NULL;

-- ── 6. Record migration ──────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
    '0033_auth_context_enrichment',
    now(),
    'Add id_app_user/auth columns to app_users; set is_default for single-context users; wire credentials.user_id'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
