-- CLM-19636: app_user_contexts — index FK column, enforce single default, backfill credentials link
--
-- Findings from DB inspection (2026-06-18):
--   • app_user_contexts.app_user_id UUID FK → app_users.id  EXISTS (was undocumented as a gap)
--   • auth.credentials.user_id UUID → app_users.id          EXISTS and is populated for all 3 current users
--   • No index on app_user_contexts(app_user_id)            MISSING — this is the login-JOIN hot path
--   • No uniqueness guard on is_default=true per user       MISSING — multiple defaults = ambiguous context
--   • 40,161 of 43,395 context rows have is_default=true    CORRECT
--   • New invite/BWS users: credentials.user_id stays NULL  EXPECTED — they have no legacy context

BEGIN;

-- Index the FK column — Postgres does not auto-index FK columns, and the login
-- JOIN hits app_user_contexts(app_user_id) on every authentication.
CREATE INDEX IF NOT EXISTS idx_app_user_contexts_app_user_id
  ON public.app_user_contexts (app_user_id);

-- Partial index for the login-time context lookup: the hot-path JOIN condition is
-- ctx.app_user_id = u.id AND ctx.is_default = true.
-- The partial index covers exactly that predicate and makes the lookup O(1) per user.
CREATE INDEX IF NOT EXISTS idx_app_user_contexts_default_lookup
  ON public.app_user_contexts (app_user_id)
  WHERE is_default = true;

-- Unique partial index: at most one default context per app_users row.
-- Guards against double-default rows that would cause ambiguous context at login.
CREATE UNIQUE INDEX IF NOT EXISTS uq_app_user_contexts_one_default
  ON public.app_user_contexts (app_user_id)
  WHERE is_default = true;

-- Backfill credentials.user_id for any rows where the legacy app_users link is absent.
-- Joins auth entity → legacy profile mirror via integer id_app_user match.
-- All current credentials already have user_id populated; this guards future data imports
-- (e.g. a new direct-client org whose users are imported but credentials.user_id not set).
-- BWS self-registered users are unaffected: they have no id_app_user, so the JOIN never matches.
UPDATE auth.credentials c
SET    user_id = u.id
FROM   public.app_user a
JOIN   public.app_users u ON u.id_app_user = a.id_app_user
WHERE  c.app_user_id = a.id
  AND  c.user_id     IS NULL
  AND  a.id_app_user IS NOT NULL;

COMMIT;
