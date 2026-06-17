# Roles & Permissions — Schema

**Status: GAP** — No formal roles or permissions tables exist in the current schema.

**Jira:** [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638) — Permission System  
**Related:** [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664) — Route Access Control, [CLM-19667](https://workflow.gabriels.net/browse/CLM-19667) — Navigation Visibility by Role, [CLM-19644](https://workflow.gabriels.net/browse/CLM-19644) — MLS Coordinator Role Cleanup

---

## Current State

Authorization in Velocity CRM is currently derived from a single integer column on `public.app_user`:

```sql
public.app_user.record_type  INTEGER  -- 2 = agent, 3 = admin/broker
```

This integer:
- Has no FK to a type definition table
- Has no named CHECK constraint
- Is not self-documenting — the meaning of `2` and `3` is only known by reading application code
- Cannot be extended without a code change
- Cannot express partial permissions (e.g. an agent with admin access to one module)

There is no:
- `public.roles` table
- `public.user_roles` assignment table
- `public.permissions` table
- Route-level access control table
- Navigation visibility configuration table

---

## Known Gaps

- **No roles table** — roles are hard-coded as `record_type` integers. Adding a new role (e.g. MLS Coordinator, Office Manager) requires a code change and re-deploy. → [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638)

- **No granular permissions** — access is binary per `record_type`. No way to grant partial admin access or create org-specific custom roles. → [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638)

- **No route-permission mapping** — frontend route access is gated by `record_type` in component code only. No server-side enforcement table means the backend cannot independently validate what a given role may access. → [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664)

- **No navigation config table** — which nav items are visible per role is hard-coded in frontend components. Changing visibility requires a frontend deploy. → [CLM-19667](https://workflow.gabriels.net/browse/CLM-19667)

- **MLS Coordinator role exists in legacy but not in Velocity** — referenced in legacy data but has no equivalent `record_type` value or permissions in the current system. → [CLM-19644](https://workflow.gabriels.net/browse/CLM-19644)

---

## Proposed Schema (starting point for DB team review)

The following is a **starting point for discussion only** — not a final design. DB team should evaluate, challenge, and propose the final schema in the `## Proposed Changes` section below.

```sql
-- Role definitions (seeded at migration time, rarely changed)
CREATE TABLE IF NOT EXISTS public.roles (
    id           UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id       UUID    REFERENCES public.organizations(id),  -- NULL = system-wide role
    key          TEXT    NOT NULL,          -- 'agent', 'admin', 'broker', 'mls_coordinator'
    label        TEXT    NOT NULL,
    description  TEXT,
    is_system    BOOLEAN NOT NULL DEFAULT false,  -- system roles cannot be deleted
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_roles_org_key UNIQUE (org_id, key)
);

CREATE TRIGGER set_roles_updated_at
    BEFORE UPDATE ON public.roles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- User → Role assignments (many-to-many, org-scoped)
CREATE TABLE IF NOT EXISTS public.user_roles (
    id           UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    app_user_id  UUID    NOT NULL REFERENCES public.app_user(id),
    role_id      UUID    NOT NULL REFERENCES public.roles(id),
    org_id       UUID    NOT NULL REFERENCES public.organizations(id),
    granted_by   UUID    REFERENCES public.app_user(id),  -- NULL = seeded/migrated
    granted_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at   TIMESTAMPTZ,  -- NULL = active

    CONSTRAINT uq_user_role_org UNIQUE (app_user_id, role_id, org_id)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_app_user_id ON public.user_roles(app_user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON public.user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_org_id ON public.user_roles(org_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_active
    ON public.user_roles(app_user_id, org_id)
    WHERE revoked_at IS NULL;

-- Suggested initial seed data (for review)
-- INSERT INTO public.roles (key, label, is_system) VALUES
--     ('agent',           'Agent',           true),
--     ('admin',           'Administrator',   true),
--     ('broker',          'Broker',          true),
--     ('mls_coordinator', 'MLS Coordinator', true);
```

> **This is a proposal for discussion — not a migration.** The actual migration file goes in `dotnet-api/src/VelocityCRM.Data/Migrations/` only after this design is approved.

---

## Proposed Changes

*DB team: replace or extend the proposed schema above with your recommendation. Key decisions to address:*
- *Should roles be org-scoped, global, or both?*
- *Do we need a permissions table, or is role-level sufficient?*
- *Migration path from `record_type` to the new roles system?*

---

## Open Questions

1. Should roles be **org-scoped** (same user has different roles in different orgs) or **global** (one role per user across all orgs)?
2. Do we need a **permissions table** (`public.permissions`) with granular per-route entries, or is role-level access control sufficient for the immediate term?
3. Which initial roles should be seeded: `agent`, `admin`, `broker`, `mls_coordinator`? Are there others?
4. What is the **migration path** from `record_type = 2/3` to the new roles table? Should `record_type` be kept as a legacy column alongside `user_roles`, or deprecated immediately?
5. Should role assignment require approval (i.e. a `requested_at` / `approved_by` flow), or is direct grant sufficient?
6. Should this migration run before or after the `app_user.status` column migration? (Dependencies need sequencing.)
