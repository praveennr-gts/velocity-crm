# Roles, Teams & Permissions — Schema

**Status: IMPLEMENTED** — migration `0027_roles_and_teams.sql`  
**Jira:** [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638) — ✅ Done  
**Related:** [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664) — Route Access Control (frontend task)

---

## Design decision — column, not table

After review, the formal role system was implemented as a **single named column on `app_user`** rather than a separate `roles` table + `user_roles` junction. Rationale:

- Each user has exactly one role per org (one-to-one relationship — no benefit to a join table)
- Role values are a fixed set (`owner|admin|manager|agent`) — not org-defined custom strings
- A TEXT column with a CHECK constraint is simpler, faster to query, and JWT-friendly
- Granular permission keys (if needed later) can be layered on top without changing this model

---

## `app_user.role` column

```sql
ALTER TABLE public.app_user
  ADD COLUMN role TEXT NOT NULL DEFAULT 'agent';

ALTER TABLE public.app_user
  ADD CONSTRAINT chk_app_user_role
  CHECK (role IN ('owner', 'admin', 'manager', 'agent'));
```

| Role | Who | What they can do |
|------|-----|-----------------|
| `owner` | Org creator / primary broker | Full org access, user management, invite, impersonate, delete org |
| `admin` | Designated admin | Same as owner except cannot delete org |
| `manager` | Team lead with elevated visibility | All contacts/leads within their teams; no user management |
| `agent` | Standard user | Own contacts, listings, activities, social posts |

**Authorization is additive:** owner satisfies admin checks; owner + admin satisfy manager checks.

### JWT claim

`role` is a first-class JWT claim, mapped to `ClaimTypes.Role` in the .NET API's JWT validation:

```json
{ "sub": "...", "org_id": "...", "role": "owner", ... }
```

### .NET API authorization

```csharp
// Exactly owner:
[Authorize(Roles = "owner")]

// Owner or admin:
[Authorize(Policy = "RequireAdmin")]   // → RequireRole("owner", "admin")

// Owner, admin, or manager:
[Authorize(Policy = "RequireManager")] // → RequireRole("owner", "admin", "manager")

// Any authenticated user:
[Authorize]
```

### Backfill from `record_type`

Migration 0027 backfilled the column from the legacy integer:

| `record_type` | → `role` |
|---------------|----------|
| `1` (mls-coordinator / platform admin) | `admin` |
| `3` (broker / org admin) | `owner` |
| `2` (agent) | `agent` |
| `4` (virtual) | `agent` |

`record_type` is **deprecated** — kept for legacy microservice interop only. Will be dropped once legacy services stop reading it from the JWT.

---

## `public.teams`

Optional sub-org grouping for multi-office brokerages. Solo agents and small orgs do not need teams.

```sql
CREATE TABLE IF NOT EXISTS public.teams (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES public.organizations(id),
  name        TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_teams_org_name UNIQUE (org_id, name)
);
```

| Column | Notes |
|--------|-------|
| `org_id` | Tenant scope — always filter by this |
| `name` | Team/office name — unique per org |

**Index:** `idx_teams_org_id` on `(org_id)`  
**Trigger:** `set_teams_updated_at` → `set_updated_at()`

---

## `public.team_members`

User ↔ team membership junction.

```sql
CREATE TABLE IF NOT EXISTS public.team_members (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id     UUID        NOT NULL REFERENCES public.teams(id)    ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES public.app_user(id) ON DELETE CASCADE,
  is_lead     BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_team_members_team_user UNIQUE (team_id, user_id)
);
```

| Column | Notes |
|--------|-------|
| `is_lead` | `true` = team lead; grants manager-level data visibility over this team without org-wide admin rights |

**Indexes:** `idx_team_members_team_id`, `idx_team_members_user_id`

A user can be in multiple teams. Deleting a team cascades to remove all its memberships.

---

## API endpoints

The Teams API is in the .NET API at `/api/teams`. See [backend.md](../../architecture/teams/backend.md) §3.2 for the full endpoint list.

---

## Remaining gaps

- **Frontend permission key migration** — nav/page guards still read `record_type` in legacy frontend code. Mike needs to update `isUserAuthorized()` to read the `role` JWT claim instead. → [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664)

- **Granular permission keys** — not yet needed. If fine-grained control is required in the future (e.g. agent with restricted listing access), a `permissions` TEXT array on `app_user` or a `public.permission_grants` table can be added without disrupting the `role` column. See [user-account-structure.md §7](../../architecture/user-account-structure.md#7-remaining-gaps) for the proposed key list.
