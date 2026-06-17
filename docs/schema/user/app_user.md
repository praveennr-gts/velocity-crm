# public.app_user

**Purpose:** The Velocity CRM authentication entity. One row per person who can log in to Velocity CRM. This is NOT the legacy profile table — see [app_user_contexts.md](app_user_contexts.md) for `public.app_users` (the legacy mirror with 43k rows).

The `.NET Core API` owns all reads and writes to this table. Row count: ~3–10 per org (small — one per active Velocity user, not one per legacy profile).

---

## Current Schema

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `org_id` | UUID | NOT NULL | — | Tenant scope |
| `email` | TEXT | NOT NULL | — | Login email |
| `first_name` | VARCHAR(100) | NOT NULL | `''` | |
| `last_name` | VARCHAR(100) | NOT NULL | `''` | |
| `record_type` | INTEGER | NOT NULL | `2` | 2 = agent, 3 = admin/broker. Opaque legacy integer. |
| `crm_enabled` | BOOLEAN | NOT NULL | `true` | Whether the user has CRM access |
| `authorize_login_as` | BOOLEAN | NOT NULL | `false` | Permits impersonation by admins |
| `authentication_token` | UUID | NOT NULL | `gen_random_uuid()` | Legacy auth token — consumed by legacy microservices |
| `id_app_user` | INTEGER | NULL | — | Legacy integer PK from old platform |
| `id_app_user_context` | INTEGER | NULL | — | Legacy context integer |
| `id_website` | INTEGER | NULL | — | Broker website ID (sourced from legacy via `app_users.external_id`) |
| `id_account_group` | INTEGER | NULL | — | Broker account group ID |
| `id_account` | INTEGER | NULL | — | Account ID |
| `id_agent` | TEXT | NULL | — | Legacy agent string key |
| `account_hierarchy` | TEXT | NULL | — | Slash-separated ancestor IDs (e.g. `/1/42/`) |
| `deleted_at` | TIMESTAMPTZ | NULL | — | Soft delete — NULL = active |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `now()` | |

---

## Constraints & Indexes

| Name | Type | Definition | Status |
|---|---|---|---|
| `app_user_pkey` | PRIMARY KEY | `id` | Confirmed |
| *(unverified)* | FOREIGN KEY | `org_id → public.organizations(id)` | Needs DB verification |
| *(unverified)* | INDEX | `org_id` | Needs DB verification |
| *(none)* | UNIQUE | No unique constraint on `(org_id, lower(email))` | **Gap** |

> DB team: please verify the FK constraint and index on `org_id` against the staging database and update this table.

---

## Relationships

| Related table | Join | Direction |
|---|---|---|
| `auth.credentials` | `agent_id → this.id` | ← credentials point here |
| `auth.refresh_tokens` | `agent_id → this.id` | ← session tokens point here |
| `auth.invite_tokens` | `target_app_user_id → this.id` | ← pending invites point here |
| `auth.impersonate_tokens` | `target_app_user_id → this.id` | ← impersonation tokens point here |
| `public.user_sync_prefs` | `user_id → this.id` | ← sync preferences (agents and brokers) |
| `public.contacts` | `agent_id → this.id` | ← CRM contacts owned by this user |
| `public.activities` | `agent_id → this.id` | ← CRM activities owned by this user |
| `public.leads` | `agent_id → this.id` | ← CRM leads owned by this user |
| `public.app_users` | `this.id_app_user ~ app_users.external_id` | Integer match — no UUID FK |
| `public.organizations` | `this.org_id → organizations.id` | Tenant scope |

> **All CRM data keys off `app_user`.** There is no separate `public.agents` table — agents and brokers are both `app_user` rows distinguished by `record_type`. Every CRM table that was previously described as having `agent_id → agents(id)` now has `agent_id → app_user(id)` (migration `0032_appuser_restructure`).

---

## Known Gaps

- **No `status` column** — only `crm_enabled` (boolean). No way to express suspended, pending-verification, or invited states as distinct values. → [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635)

- **`record_type` is an opaque integer** — values `2=agent, 3=admin/broker` are known only by reading application code. No FK to a type definition table. No CHECK constraint. Not extensible without code changes. → [CLM-19644](https://workflow.gabriels.net/browse/CLM-19644)

- **No role association** — no `role_id` FK, no roles table. All permission checks derive from `record_type` alone. Cannot express partial permissions or custom roles. → [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638)

- **No unique constraint on email within org** — two rows with the same email in the same org are possible. Minimum recommended: `UNIQUE (org_id, lower(email))`. → [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635)

- **No `org_id` FK constraint confirmed** — `org_id` exists but whether a named `FOREIGN KEY` constraint references `organizations(id)` is unverified against the live DB. → [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635)

- **No named index on `org_id`** — every query filters by `org_id`; without an explicit index this is a sequential scan on large orgs. Needs live DB verification. → [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635)

- **No profile fields** — no `phone`, `avatar_url`, `timezone`, `locale`. Profile data lives in `public.app_users` (legacy mirror) with no live-update path from user actions in Velocity. → [CLM-19647](https://workflow.gabriels.net/browse/CLM-19647)

- **No `last_login_at` timestamp** — no way to identify inactive accounts or enforce session expiry policies. → [CLM-19659](https://workflow.gabriels.net/browse/CLM-19659)

- **Legacy integer columns are static** — `id_website`, `id_account_group`, `id_account`, `id_agent`, `account_hierarchy` are populated at user creation from the legacy system. There is no documented sync mechanism to keep them current if the legacy system changes. → [CLM-19644](https://workflow.gabriels.net/browse/CLM-19644)

---

## Proposed Changes

*DB team: fill this section in on your review branch (`db/schema-user`). Be specific — column name, type, constraint name, index definition.*

---

## Open Questions

1. Should `email` be unique per org, globally unique, or left as-is? (Affects multi-org users sharing one email.)
2. Should `record_type` be replaced by a `role_id UUID FK` or converted to a named enum? Coordinate with [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638).
3. Do legacy integer columns (`id_website`, `id_account_group`, etc.) need a sync job, or is the value at creation time acceptable for the foreseeable future?
4. What states should a user `status` enum cover? Suggested: `active`, `inactive`, `invited`, `suspended`.
5. Is there a FK constraint on `org_id → organizations(id)` in the live staging DB? Please verify with `\d public.app_user` and update the constraints table above.
