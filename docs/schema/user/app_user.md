# public.app_user

**Purpose:** The Velocity CRM authentication and identity entity. One row per person who can log in to Velocity CRM — agents, brokers, and admins alike. The `.NET Core API` owns all reads and writes to this table.

> **Not** the legacy profile table. See [app_user_contexts.md](app_user_contexts.md) for `public.app_users` (the legacy mirror with ~43k rows).

---

## Current Schema (verified against staging)

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `org_id` | UUID | NOT NULL | — | Tenant scope → `organizations(id)` |
| `external_id` | TEXT | NULL | — | UNIQUE — legacy string identifier |
| `email` | TEXT | NULL | — | Login email |
| `name` | TEXT | NULL | — | Full name (denormalized; used alongside first_name/last_name) |
| `first_name` | TEXT | NULL | — | |
| `last_name` | TEXT | NULL | — | |
| `phone` | TEXT | NULL | — | Contact phone number |
| `profile_image_url` | TEXT | NULL | — | Avatar URL |
| `agent_title` | TEXT | NULL | — | Professional title (e.g. "Senior Agent") |
| `website_url` | TEXT | NULL | — | Personal/brokerage website |
| `role` | TEXT | NOT NULL | `'agent'` | **New role system** — `owner` \| `admin` \| `manager` \| `agent`. Replaces `record_type` for all permission logic. See [roles.md](roles.md). |
| `record_type` | INTEGER | NULL | `2` | **DEPRECATED** — `2 = agent`, `3 = broker/admin`. Kept for legacy microservice interop only. Do not read in new code; read `role` instead. Will be dropped in a future migration. |
| `role_id` | INTEGER | NULL | — | Legacy FK placeholder — not used in the new role system |
| `role_name` | TEXT | NULL | — | Legacy string identifier — `'mls-coordinator'` for that special nav role |
| `crm_enabled` | BOOLEAN | NOT NULL | `true` | Whether the user has CRM access |
| `authorize_login_as` | BOOLEAN | NOT NULL | `false` | Permits admin impersonation |
| `is_team_leader` | BOOLEAN | NOT NULL | `false` | Whether this user leads a team |
| `utc_offset_minutes` | INTEGER | NOT NULL | `0` | User timezone offset in minutes |
| `status` | TEXT | NOT NULL | `'active'` | `active` \| `pending_verification` \| `suspended` \| `invited` |
| `email_verified_at` | TIMESTAMPTZ | NULL | — | When email was verified. NULL = not yet verified. Only gates access for `registered` org users. |
| `tos_accepted_at` | TIMESTAMPTZ | NULL | — | When Terms of Service were accepted (BWS registration). NULL for direct-client users. |
| `last_login_at` | TIMESTAMPTZ | NULL | — | Updated on every successful authentication |
| `authentication_token` | UUID | NOT NULL | `gen_random_uuid()` | Legacy auth token — consumed by legacy microservices |
| `id_app_user` | INTEGER | NULL | — | UNIQUE — legacy integer PK from old platform |
| `id_website` | INTEGER | NULL | — | Legacy: broker website ID |
| `id_account_group` | INTEGER | NULL | — | Legacy: broker account group ID |
| `id_account` | INTEGER | NULL | — | Legacy: account ID |
| `id_agent` | TEXT | NULL | — | Legacy: agent string key |
| `account_hierarchy` | TEXT | NULL | — | Legacy slash-separated ancestor IDs (e.g. `/1/42/`). Not populated for `registered` (BWS) users. |
| `deleted_at` | TIMESTAMPTZ | NULL | — | Soft delete — NULL = active |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `now()` | Auto-updated by `agents_set_updated_at` trigger |

---

## Constraints & Indexes (verified against staging)

| Name | Type | Definition | Status |
|---|---|---|---|
| `agents_pkey` | PRIMARY KEY | `id` | Live |
| `fk_agents_org` | FOREIGN KEY | `org_id → public.organizations(id) ON DELETE CASCADE` | Live |
| `agents_external_id_key` | UNIQUE | `external_id` | Live |
| `uq_agents_org_email` | UNIQUE | `(org_id, email)` | Live |
| `uq_app_user_org_lower_email` | UNIQUE PARTIAL | `(org_id, lower(email)) WHERE deleted_at IS NULL` | Live — added migration 0023 |
| `idx_app_user_authentication_token` | UNIQUE INDEX | `authentication_token` | Live |
| `idx_app_user_id_app_user` | UNIQUE PARTIAL INDEX | `id_app_user WHERE id_app_user IS NOT NULL` | Live |
| `agents_email_lower_idx` | INDEX | `lower(email)` | Live |
| `idx_agents_deleted_at` | PARTIAL INDEX | `deleted_at WHERE deleted_at IS NULL` | Live |
| `idx_agents_id_account_group` | PARTIAL INDEX | `id_account_group WHERE id_account_group IS NOT NULL` | Live |
| `idx_agents_id_website` | PARTIAL INDEX | `id_website WHERE id_website IS NOT NULL` | Live |
| `idx_app_user_id_agent` | PARTIAL INDEX | `id_agent WHERE id_agent IS NOT NULL` | Live |
| `chk_app_user_status` | CHECK | `status IN ('active', 'pending_verification', 'suspended', 'invited')` | Live — added migration 0023 |
| `chk_app_user_role` | CHECK | `role IN ('owner', 'admin', 'manager', 'agent')` | Live — added migration 0027 |
| `idx_app_user_org_role` | INDEX | `(org_id, role)` | Live — added migration 0027 |
| `agents_set_updated_at` | TRIGGER | `BEFORE UPDATE` — calls `set_updated_at()` | Live (name carries old prefix — cosmetic only) |

> **Note on legacy constraint names:** PK is `agents_pkey`, trigger is `agents_set_updated_at` — these carry the old `agents` table prefix from before the `app_user` rename. No functional impact. A housekeeping migration can rename if desired.

---

## Relationships

| Related table | Join | Direction |
|---|---|---|
| `public.organizations` | `this.org_id → organizations.id` | Tenant scope |
| `auth.credentials` | `credentials.app_user_id → this.id` | ← credentials point here |
| `auth.refresh_tokens` | `refresh_tokens.app_user_id → this.id` | ← session tokens point here |
| `auth.invite_tokens` | `invite_tokens.app_user_id → this.id` | ← pending invites point here |
| `auth.impersonate_tokens` | `impersonate_tokens.target_app_user_id → this.id` | ← impersonation tokens point here |
| `auth.password_reset_tokens` | `password_reset_tokens.app_user_id → this.id` | ← reset tokens point here |
| `auth.email_verification_tokens` | `email_verification_tokens.user_id → this.id` | ← BWS email verification tokens |
| `public.user_sync_prefs` | `user_sync_prefs.user_id → this.id` | ← sync preferences |
| `public.user_mls_subscriptions` | `user_mls_subscriptions.user_id → this.id` | ← MLS subscriptions (BWS users) |
| `public.team_members` | `team_members.user_id → this.id` | ← team memberships for this user |
| `public.contacts` | `contacts.agent_id → this.id` | ← CRM contacts owned by this user |
| `public.activities` | `activities.agent_id → this.id` | ← CRM activities owned by this user |
| `public.leads` | `leads.agent_id → this.id` | ← CRM leads owned by this user |
| `public.app_users` | `this.id_app_user ~ app_users.external_id` | Integer match — no UUID FK |
| `public.organizations` | `this.org_id → organizations.id` | Tenant scope |

> **All CRM data keys off `app_user`.** There is no separate `public.agents` table — agents and brokers are both `app_user` rows distinguished by `role` (migration `0027_roles_and_teams`). The legacy `record_type` integer is deprecated.

---

## Status Values

| Value | Meaning | Who |
|---|---|---|
| `active` | Normal active account | All users (default) |
| `pending_verification` | Registered but email not yet verified | `registered` org users only |
| `suspended` | Account suspended by admin | Any user |
| `invited` | Invite sent; user has not accepted yet | Any user |

The `email_verified_at` gate only applies when `organizations.client_type = 'registered'`. Direct-client users are pre-verified through the onboarding process.

---

## Known Gaps

- ~~**`record_type` is an opaque integer**~~ — ✅ **Resolved (migration 0027).** `app_user.role` TEXT column (`owner|admin|manager|agent`) is now the authoritative role field. `record_type` is deprecated.

- ~~**No formal roles/permissions system**~~ — ✅ **Resolved (migration 0027).** `role` column + `teams`/`team_members` tables implement the new role system. → [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638)

- **Granular permission keys not yet wired** — page/nav gating still reads `record_type` in the legacy frontend. Mike needs to update permission checks to read the `role` JWT claim. → [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664)

- **No `app_user_contexts` UUID FK** — contexts are linked only via integer `id_app_user_context`. No UUID foreign key exists. → [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652)

- **Legacy integer columns are static** — `id_website`, `id_account_group`, `id_account`, `id_agent`, `account_hierarchy` are populated at user creation from the legacy system. No documented sync mechanism. → [CLM-19644](https://workflow.gabriels.net/browse/CLM-19644)

- **`name` vs `first_name`/`last_name`** — both exist. `name` appears to be a full-name denormalization. Unclear which is authoritative; should be documented and enforced. No ticket yet.

- **`uq_agents_org_email` and `uq_app_user_org_lower_email` overlap** — two unique constraints on email per org: one case-sensitive (`org_id, email`), one case-insensitive partial (`org_id, lower(email) WHERE deleted_at IS NULL`). The case-insensitive partial index (0023) is the correct one. The case-sensitive constraint predates it. A housekeeping migration should drop `uq_agents_org_email`. No ticket yet.

---

## Proposed Changes

*DB team: fill this section in on your review branch (`db/schema-user`).*

---

## Open Questions

1. ~~Should `record_type` be replaced?~~ — ✅ Resolved: `role` TEXT column is the replacement. `record_type` will be dropped once legacy microservices no longer read it from the JWT.
2. Which is authoritative for display — `name` or `first_name` + `last_name`? Should `name` be deprecated?
3. Should `uq_agents_org_email` (case-sensitive) be dropped now that `uq_app_user_org_lower_email` (case-insensitive) is in place?
4. Do legacy integer columns (`id_website`, `id_account_group`, etc.) need a sync job, or is the value at creation time acceptable?
