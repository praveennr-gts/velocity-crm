# public.user_sync_prefs

**Purpose:** Durable server-side storage for per-user sync preferences that were previously persisted only in `localStorage` (lost on device change or new browser). One row per user, upserted on every preference change. Applies to agents and brokers equally — both are rows in `public.app_user`.

Managed by the **Fastify CRM API** via `GET/PUT /sync-prefs`. Created by migration `0020_agent_sync_prefs` (table), renamed by `0021_rename_user_sync_prefs` (table + column names corrected).

---

## Current Schema

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `org_id` | UUID | NOT NULL | — | Tenant scope → `organizations(id)` |
| `user_id` | UUID | NOT NULL | — | Owner → `app_user(id)` (agent or broker) |
| `contact_push_opt_in` | BOOLEAN | NULL | `NULL` | `NULL` = never decided (show consent prompt); `true` = push CRM contacts to provider; `false` = pull-only |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `now()` | Auto-updated by `set_updated_at` trigger |

---

## Constraints & Indexes

| Name | Type | Definition | Status |
|---|---|---|---|
| `agent_sync_prefs_pkey` | PRIMARY KEY | `id` | Live (name not renamed — cosmetic only) |
| `uq_user_sync_prefs_user` | UNIQUE | `user_id` | Live — one pref row per user |
| `agent_sync_prefs_org_id_fkey` | FOREIGN KEY | `org_id → organizations(id) ON DELETE CASCADE` | Live |
| `agent_sync_prefs_agent_id_fkey` | FOREIGN KEY | `user_id → app_user(id) ON DELETE CASCADE` | Live |
| `idx_user_sync_prefs_org_id` | INDEX | `org_id` | Live |
| `user_sync_prefs_set_updated_at` | TRIGGER | `BEFORE UPDATE` — calls `set_updated_at()` | Live |

> **Note:** The primary key and FK constraint names still carry the `agent_sync_prefs_` prefix — a PostgreSQL limitation (renaming a table does not rename its constraint names). These are cosmetic only and do not affect query behaviour. A future housekeeping migration can rename them if desired.

---

## Relationships

| Related table | Join | Direction |
|---|---|---|
| `public.app_user` | `this.user_id → app_user.id` | Scoped to the logged-in user |
| `public.organizations` | `this.org_id → organizations.id` | Tenant scope |

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/sync-prefs` | Returns `{ contactPushOptIn: boolean \| null }` for the current user |
| `PUT` | `/sync-prefs` | Upserts `{ contactPushOptIn?: boolean \| null }` |

Scoped by `(orgId, userId)` from `req.scope` (JWT claim). Row is created on first `PUT`; `GET` returns `null` until a preference is saved.

---

## Extensibility

The table is designed to hold additional per-user sync preferences as the platform grows. New boolean/text/jsonb columns can be added in future migrations without breaking the `GET/PUT /sync-prefs` contract — clients should ignore unknown fields.

---

## Known Gaps

- **Constraint names carry old prefix** — `agent_sync_prefs_pkey`, `agent_sync_prefs_org_id_fkey`, `agent_sync_prefs_agent_id_fkey` are cosmetically wrong after the rename. No functional issue; rename via `ALTER TABLE ... RENAME CONSTRAINT` in a housekeeping migration if desired.
- **No per-provider preference** — `contact_push_opt_in` is currently provider-agnostic (applies to all connected providers). If Outlook sync is added, a `provider` column may be needed.

---

## Proposed Changes

*DB team: fill this section in on your review branch (`db/schema-user`).*

---

## Open Questions

1. Should `contact_push_opt_in` be per-provider when Outlook sync ships, or remain a single global preference?
2. Should the old constraint names be cleaned up in a housekeeping migration, or left as-is?
