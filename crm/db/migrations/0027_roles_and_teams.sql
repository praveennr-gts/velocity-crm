-- 0027_roles_and_teams.sql
-- New independent role system + org team/office structure.
-- Replaces legacy record_type numeric codes with a named role column.
-- record_type is preserved but deprecated — drop in a future migration
-- once frontend/legacy code is updated to use the role claim.

BEGIN;

-- ── app_user.role ─────────────────────────────────────────────────────────────

ALTER TABLE public.app_user
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'agent';

-- Backfill from record_type:
--   1 = mls-coordinator / platform admin  → admin
--   3 = broker / org admin                → owner
--   2 = agent (default)                   → agent
--   4 = virtual                           → agent
UPDATE public.app_user SET role = 'admin' WHERE record_type = 1;
UPDATE public.app_user SET role = 'owner' WHERE record_type = 3;

ALTER TABLE public.app_user
  ADD CONSTRAINT chk_app_user_role
  CHECK (role IN ('owner', 'admin', 'manager', 'agent'));

CREATE INDEX IF NOT EXISTS idx_app_user_org_role
  ON public.app_user (org_id, role);

COMMENT ON COLUMN public.app_user.role IS
  'New role system: owner|admin|manager|agent. Replaces record_type numeric codes.';
COMMENT ON COLUMN public.app_user.record_type IS
  'DEPRECATED — use role column. Kept for legacy microservice interop. Will be dropped.';

-- ── public.teams ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.teams (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES public.organizations(id),
  name        TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_teams_org_name UNIQUE (org_id, name)
);

CREATE INDEX IF NOT EXISTS idx_teams_org_id
  ON public.teams (org_id);

CREATE TRIGGER set_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.teams IS
  'Optional sub-org grouping (offices, branches, teams). Large orgs use this; solo agents do not.';

-- ── public.team_members ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.team_members (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id     UUID        NOT NULL REFERENCES public.teams(id)    ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES public.app_user(id) ON DELETE CASCADE,
  is_lead     BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_team_members_team_user UNIQUE (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_members_team_id
  ON public.team_members (team_id);

CREATE INDEX IF NOT EXISTS idx_team_members_user_id
  ON public.team_members (user_id);

COMMENT ON COLUMN public.team_members.is_lead IS
  'Team lead — manager-level data visibility over this team without org-wide admin rights.';

COMMIT;
