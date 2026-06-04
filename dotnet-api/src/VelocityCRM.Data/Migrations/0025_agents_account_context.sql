-- 0025_agents_account_context.sql
-- Add legacy account context fields to agents and organizations.
-- Required for Elasticsearch listing queries which scope by:
--   agents.id_agent_legacy  → ES filter: agents[].id
--   agents.id_website       → selects ES index alias (listings-website-{n}-*)
--   agents.id_account_group → company-level listing scope
--   agents.id_account       → office-level listing scope
--   agents.account_hierarchy → hierarchical cross-office filtering
--
-- These map directly from legacy AppUser_Contexts per agent.
-- Phase 1 only — multi-context, team membership, and service areas
-- are covered in future migrations (see listings-module-spec.md §Section 16).

BEGIN;

-- ── agents ────────────────────────────────────────────────────────────────────

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS id_account_group  INTEGER,
  ADD COLUMN IF NOT EXISTS id_account        INTEGER,
  ADD COLUMN IF NOT EXISTS id_agent_legacy   TEXT,        -- e.g. "82278-aux0000003" (ES agents[].id filter)
  ADD COLUMN IF NOT EXISTS id_website        INTEGER,     -- determines ES alias: listings-website-{n}-*
  ADD COLUMN IF NOT EXISTS account_hierarchy TEXT;        -- e.g. "170/165/2/169/82268/82278"

COMMENT ON COLUMN public.agents.id_account_group  IS 'Legacy IdAccountGroup — broker/company group. Used for company-level ES listing scope.';
COMMENT ON COLUMN public.agents.id_account        IS 'Legacy IdAccount — office account. Used for office-level ES listing scope.';
COMMENT ON COLUMN public.agents.id_agent_legacy   IS 'Legacy IdAgent value from AppUser_Contexts (e.g. "82278-aux0000003"). Used as ES filter: agents[].id.';
COMMENT ON COLUMN public.agents.id_website        IS 'Legacy IdWebsite — determines which ES alias to query (listings-website-{id}-*).';
COMMENT ON COLUMN public.agents.account_hierarchy IS 'Slash-delimited legacy account hierarchy (e.g. "170/165/2/169/82268/82278"). Used for team/company scope.';

-- ── organizations ─────────────────────────────────────────────────────────────

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS id_account_group  INTEGER,
  ADD COLUMN IF NOT EXISTS id_website        INTEGER;

COMMENT ON COLUMN public.organizations.id_account_group IS 'Legacy IdAccountGroup — maps org to broker group for company-level listing queries.';
COMMENT ON COLUMN public.organizations.id_website       IS 'Legacy IdWebsite — determines ES alias for all agents in this org.';

-- ── Indexes ───────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_agents_id_website       ON public.agents (id_website)       WHERE id_website IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agents_id_account_group ON public.agents (id_account_group) WHERE id_account_group IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agents_id_agent_legacy  ON public.agents (id_agent_legacy)  WHERE id_agent_legacy IS NOT NULL;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0025_agents_account_context', now(),
        'Add id_account_group, id_account, id_agent_legacy, id_website, account_hierarchy to agents; id_account_group + id_website to organizations')
ON CONFLICT (version) DO NOTHING;

COMMIT;
