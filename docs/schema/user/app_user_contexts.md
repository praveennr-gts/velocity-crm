# public.app_users + public.app_user_contexts

**Purpose:** These two tables are a migrated snapshot of the legacy platform's user data. They are entirely separate from `public.app_user` — which is the Velocity auth entity (see [app_user.md](app_user.md)).

- **`public.app_users`** (~43,000 rows) — profile data imported from the legacy system. One row per person who ever existed in the legacy platform. Read-heavy reference table.
- **`public.app_user_contexts`** (~43,400 rows) — context rows from the legacy system. Each context represents a user's membership in an org/account combination.

Neither table is written to by user actions in Velocity CRM. They are populated at migration time and used as a read-only reference.

> **Naming hazard:** `public.app_users` (with "s") and `public.app_user` (without "s") are completely different tables. Every query must reference the correct one. See [app_user.md](app_user.md) for the auth entity.

---

## public.app_users — Current Schema

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `external_id` | TEXT | NULL | — | Legacy integer PK as text — source of truth for `id_app_user` |
| `id_app_user` | INTEGER | NULL | — | Populated from `CAST(external_id AS INTEGER)` |
| `email` | TEXT | NOT NULL | — | |
| `first_name` | VARCHAR(100) | NULL | — | |
| `last_name` | VARCHAR(100) | NULL | — | |
| `authentication_token` | UUID | NULL | — | Legacy auth token |
| `org_id` | UUID | NULL | — | |
| `crm_enabled` | BOOLEAN | NOT NULL | `true` | |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| *(50+ additional columns)* | various | — | — | Phones, URLs, social links, brokerage fields — run `\d public.app_users` on staging for full list |

> **DB team action:** Run `\d public.app_users` on the staging database and append the remaining columns to this table. The 50+ undocumented columns are a gap. → [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635)

---

## public.app_user_contexts — Current Schema

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `external_id` | TEXT | NULL | — | Legacy id_app_user_context as text |
| `id_app_user_context` | INTEGER | NULL | — | Populated from `CAST(external_id AS INTEGER)` |
| `id_account_group` | INTEGER | NULL | — | |
| `id_account` | INTEGER | NULL | — | |
| `id_agent` | TEXT | NULL | — | |
| `account_hierarchy` | TEXT | NULL | — | |
| `is_default` | BOOLEAN | NOT NULL | `false` | |
| `is_active` | BOOLEAN | NOT NULL | `true` | |

---

## Constraints & Indexes

| Table | Name | Type | Definition | Status |
|---|---|---|---|---|
| `app_users` | *(unverified)* | INDEX | `email` | Needs DB verification |
| `app_users` | *(unverified)* | INDEX | `id_app_user` | Needs DB verification |
| `app_user_contexts` | *(unverified)* | INDEX | `id_app_user_context` | Needs DB verification |
| `app_user_contexts` | *(none)* | FOREIGN KEY | No FK to `app_user.id` | **Gap** |
| `app_user_contexts` | *(missing)* | COLUMN | No `org_id` | **Gap** |
| `app_user_contexts` | *(missing)* | COLUMN | No timestamps | **Gap** |

---

## Relationships

```
public.app_user.id_app_user  (INTEGER)
        ↕  integer match — no UUID FK
public.app_users.id_app_user  (INTEGER)
        ↑ populated from
public.app_users.external_id  (TEXT)

public.app_user.id_app_user_context  (INTEGER)
        ↕  integer match — no UUID FK
public.app_user_contexts.id_app_user_context  (INTEGER)
        ↑ populated from
public.app_user_contexts.external_id  (TEXT)
```

There are **no UUID foreign keys** between these tables and `public.app_user`. The join is via integer matching only — a structural constraint inherited from the legacy platform.

---

## Known Gaps

**app_user_contexts:**

- **No FK to `public.app_user`** — there is no `app_user_id UUID` column. Context rows cannot be found by UUID join; they require an integer match via `id_app_user_context`. Orphaned context rows are not detectable by DB constraints. → [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652)

- **No `org_id` column** — context rows cannot be directly scoped to a tenant. Multi-tenancy relies on `id_account_group`/`id_account` integers inherited from the legacy system. → [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652)

- **No `created_at` / `updated_at` timestamps** — no audit trail. No way to know when context rows were imported or whether they are stale. → [CLM-19669](https://workflow.gabriels.net/browse/CLM-19669)

- **No `deleted_at`** — no soft-delete mechanism. Inactive contexts use `is_active = false`, which is inconsistent with the rest of the schema convention. → [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652)

**app_users:**

- **50+ undocumented columns** — the full column list is unknown from documentation alone. DB team must run `\d public.app_users` on staging and complete the schema table above. → [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635)

- **No live sync** — profile data is a one-time import. Changes made in the legacy system after migration are not propagated. → [CLM-19647](https://workflow.gabriels.net/browse/CLM-19647)

- **Table name collision** — `public.app_users` (legacy, 43k rows) vs `public.app_user` (auth entity, ~3 rows/org). The difference is one trailing "s". This is a persistent source of confusion in code and queries.

---

## Proposed Changes

*DB team: fill this section in on your review branch (`db/schema-user`). Proposals for `app_user_contexts` structural improvements (FK, org_id, timestamps) are expected here.*

---

## Open Questions

1. Should `app_user_contexts` gain an `app_user_id UUID REFERENCES public.app_user(id)` column to formalize the relationship?
2. Should `app_user_contexts` gain `org_id UUID`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ` to align with schema conventions?
3. Is there a plan to keep `app_users` in sync with the legacy system on an ongoing basis, or is it a frozen snapshot?
4. Should `app_users` be renamed to `legacy_user_profiles` to eliminate the naming confusion with `app_user`? (Breaking change — needs full team sign-off.)
5. Should `is_active` on `app_user_contexts` be replaced with `deleted_at TIMESTAMPTZ` for consistency?
