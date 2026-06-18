# public.app_users + public.app_user_contexts

**Purpose:** These two tables are a migrated snapshot of the legacy platform's user data. They are entirely separate from `public.app_user` — which is the Velocity auth entity (see [app_user.md](app_user.md)).

- **`public.app_users`** (~43,000 rows) — profile data imported from the legacy system. One row per person who ever existed in the legacy platform. Read-heavy reference table; Velocity does not create rows here from user actions.
- **`public.app_user_contexts`** (~43,400 rows) — context rows from the legacy system. Each row represents a user's membership in a specific org/account combination. Most users have one context; power users (e.g. multi-office admins) can have up to 4.

> **Naming hazard:** `public.app_users` (with "s") and `public.app_user` (without "s") are completely different tables. Every query must reference the correct one. See [app_user.md](app_user.md) for the auth entity.

---

## Active Context Strategy (CLM-19636)

**How `id_app_user_context` ends up in the JWT:**

```
POST /api/auth/login
  ↓
auth.credentials  (c.app_user_id = app_user.id)
  ↓  c.user_id (UUID FK → app_users.id)
public.app_users  (legacy profile mirror)
  ↓  app_user_contexts.app_user_id = app_users.id
     AND app_user_contexts.is_default = true
public.app_user_contexts  (ctx.id_app_user_context)
  ↓
JWT: { id_app_user_context: 5455 }
```

**Key properties of this model:**

| Property | Value |
|---|---|
| Stored per-session? | **No** — determined at login from the `is_default = true` context row |
| Can a user belong to multiple contexts? | **Yes** — up to N rows in `app_user_contexts` per `app_users.id`; only the `is_default = true` row is used at login |
| Is the active context persisted between sessions? | **No** — re-resolved from DB on every login. If an admin changes `is_default`, the next login picks up the change. |
| JWT claim always set? | **Not guaranteed.** Zero (`0`) is emitted when `credentials.user_id IS NULL` (new invite/BWS users who have no legacy profile) or when the context row's `id_app_user_context` integer is NULL. |

**For new users (invite or BWS registration):**
`auth.credentials.user_id` is not populated at invite/registration time — new users have no `app_users` row and therefore no context. Their JWT carries `id_app_user_context = 0`. Legacy microservices that gate on this integer will not grant them legacy-context access, which is correct — they do not have a legacy context.

---

## public.app_users — Full Schema (verified against staging)

| Column | Type | Nullable | Notes |
|---|---|---|---|
| `id` | UUID | NOT NULL | PK |
| `external_id` | TEXT | YES | Legacy integer PK as text — source of truth for `id_app_user` |
| `id_app_user` | INTEGER | YES | Populated from `CAST(external_id AS INTEGER)` |
| `email` | TEXT | NOT NULL | |
| `first_name` | VARCHAR | NOT NULL | |
| `last_name` | VARCHAR | NOT NULL | |
| `is_password_updated` | BOOLEAN | NOT NULL | |
| `active` | BOOLEAN | NOT NULL | |
| `authorize_login_as` | BOOLEAN | NOT NULL | |
| `deactivated_at` | TIMESTAMPTZ | YES | |
| `primary_phone` | VARCHAR | YES | |
| `primary_phone_type` | INTEGER | YES | |
| `secondary_phone` | VARCHAR | YES | |
| `secondary_phone_type` | INTEGER | YES | |
| `contact_mobile` | VARCHAR | YES | |
| `contact_email` | VARCHAR | YES | |
| `contact_website` | VARCHAR | YES | |
| `secondary_email` | TEXT | YES | |
| `reply_to_email` | VARCHAR | YES | |
| `agent_title` | TEXT | YES | |
| `agent_logo` | TEXT | YES | |
| `bio` | TEXT | YES | |
| `domain_name` | VARCHAR | YES | |
| `agent_website_url` | VARCHAR | YES | |
| `agent_website_last_published_at` | TIMESTAMPTZ | YES | |
| `realtor_profile_url` | VARCHAR | YES | |
| `facebook_url` | VARCHAR | YES | |
| `twitter_url` | VARCHAR | YES | |
| `linkedin_url` | VARCHAR | YES | |
| `instagram_url` | VARCHAR | YES | |
| `youtube_url` | TEXT | YES | |
| `vimeo_url` | TEXT | YES | |
| `pinterest_url` | TEXT | YES | |
| `is_data_link_completed` | BOOLEAN | NOT NULL | |
| `lead_routing_enabled` | BOOLEAN | NOT NULL | |
| `follow_up_sms` | BOOLEAN | NOT NULL | |
| `follow_up_email` | BOOLEAN | NOT NULL | |
| `follow_up_calendar` | BOOLEAN | NOT NULL | |
| `include_my_listing_in_daily_look` | BOOLEAN | NOT NULL | |
| `include_my_listing_in_daily_quick_look` | BOOLEAN | NOT NULL | |
| `do_not_resend_verification_email` | BOOLEAN | NOT NULL | |
| `do_not_show_primary_service_area_model` | BOOLEAN | NOT NULL | |
| `confluence_help_enabled` | BOOLEAN | NOT NULL | |
| `is_email_ses_verified` | BOOLEAN | NOT NULL | |
| `existing_ses_verified_email` | VARCHAR | YES | |
| `sales_goal` | NUMERIC | YES | |
| `rentals_goal` | NUMERIC | YES | |
| `sales_commission_goal` | DOUBLE PRECISION | YES | |
| `rentals_commission_goal` | DOUBLE PRECISION | YES | |
| `stripe_customer_id` | VARCHAR | YES | |
| `stripe_default_payment_method_id` | VARCHAR | YES | |
| `id_notification_preference` | INTEGER | YES | |
| `authentication_token` | UUID | YES | Legacy auth token |
| `org_id` | UUID | YES | |
| `crm_enabled` | BOOLEAN | NOT NULL | |
| `deleted_at` | TIMESTAMPTZ | YES | |
| `created_at` | TIMESTAMPTZ | NOT NULL | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | |

---

## public.app_user_contexts — Full Schema (verified against staging)

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `external_id` | TEXT | YES | — | Legacy `id_app_user_context` as text |
| `app_user_id` | UUID | NOT NULL | — | FK → `public.app_users(id)` — links context to legacy profile |
| `id_app_user_context` | INTEGER | YES | — | Legacy integer context ID — emitted in JWT |
| `id_account_group` | INTEGER | NOT NULL | — | Legacy account group ID |
| `id_account` | INTEGER | NOT NULL | — | Legacy account ID |
| `id_agent` | VARCHAR(50) | YES | — | Legacy agent string key |
| `id_website` | INTEGER | YES | — | Legacy broker website ID |
| `name` | VARCHAR(50) | NOT NULL | — | Context display name (e.g. "Default Agent", "Master Admin") |
| `record_type` | SMALLINT | YES | — | Legacy role code — `2=agent`, `3=broker/admin` |
| `account_hierarchy` | TEXT | YES | — | Slash-separated ancestor IDs |
| `dashboard` | VARCHAR(50) | YES | — | Legacy dashboard type |
| `is_default` | BOOLEAN | NOT NULL | `false` | True for the context used at login — unique per `app_user_id` (enforced by migration 0028) |
| `is_active` | BOOLEAN | NOT NULL | `true` | |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `now()` | |

---

## Constraints & Indexes (verified against staging + migration 0028)

| Table | Name | Type | Definition | Status |
|---|---|---|---|---|
| `app_users` | `app_users_org_id_fkey` | FOREIGN KEY | `org_id → public.organizations(id)` | Live |
| `app_user_contexts` | `app_user_contexts_user_id_fkey` | FOREIGN KEY | `app_user_id → public.app_users(id)` | Live |
| `app_user_contexts` | `idx_app_user_contexts_app_user_id` | INDEX | `(app_user_id)` | Added migration 0028 |
| `app_user_contexts` | `idx_app_user_contexts_default_lookup` | PARTIAL INDEX | `(app_user_id) WHERE is_default = true` | Added migration 0028 |
| `app_user_contexts` | `uq_app_user_contexts_one_default` | UNIQUE PARTIAL INDEX | `(app_user_id) WHERE is_default = true` | Added migration 0028 |

---

## Relationships

```
auth.credentials
  ├─ app_user_id UUID → public.app_user.id   (auth entity — the Velocity login)
  └─ user_id     UUID → public.app_users.id  (legacy profile mirror — nullable;
                                              NULL for invite/BWS users with no legacy profile)

public.app_user  (auth entity)
  └─ id_app_user INTEGER  ──── integer match ────► public.app_users.id_app_user

public.app_users  (legacy profile mirror, ~43k rows)
  └─ id UUID  ◄─────── app_user_contexts.app_user_id (FK)

public.app_user_contexts  (legacy context rows, ~43k rows)
  ├─ app_user_id UUID FK → public.app_users.id
  └─ id_app_user_context INTEGER  ──► emitted to JWT as "id_app_user_context"
```

> **Critical distinction:** `public.app_user` (no "s", ~3–10 rows per org) is the **Velocity auth entity**. `public.app_users` (with "s", ~43,000 rows) is the **legacy profile mirror**. They link only via integer `id_app_user` — no UUID FK.

---

## Known Gaps

- **`id_app_user_context` can be NULL on context rows** — ~3,234 context rows have `id_app_user_context IS NULL` (older legacy imports where the integer was not set). Users linked to these rows get `id_app_user_context = 0` in their JWT. Could be backfilled via `CAST(external_id AS INTEGER)` where `external_id` is numeric. → no ticket yet

- **`credentials.user_id` not populated for new users** — invite flow and BWS registration do not set `credentials.user_id` (new users have no `app_users` row). This is correct behaviour but is undocumented in the invite flow. → [CLM-19655](https://workflow.gabriels.net/browse/CLM-19655)

- **No `deleted_at` / soft delete on `app_user_contexts`** — uses `is_active = false` for deactivation, inconsistent with the rest of the schema convention. Low priority for a read-only legacy mirror. → no ticket yet

- **No live sync from legacy system** — both tables are a one-time import. Changes in the legacy system after migration are not propagated. → [CLM-19647](https://workflow.gabriels.net/browse/CLM-19647)

- **Table name collision** — `public.app_users` (legacy, 43k rows) vs `public.app_user` (auth entity, ~3 rows/org). This is a persistent source of confusion in queries and code review. → no rename ticket yet (breaking change requiring full team sign-off)

---

## Resolved Gaps (from CLM-19636 investigation — 2026-06-18)

- ~~**No FK to `public.app_user`**~~ — `app_user_contexts.app_user_id UUID FK → app_users.id` **exists** in staging. Was incorrectly listed as a missing column.
- ~~**No timestamps on `app_user_contexts`**~~ — `created_at` and `updated_at TIMESTAMPTZ` **exist** in the table.
- ~~**50+ undocumented columns on `app_users`**~~ — Full column list documented above (verified via `information_schema`).
- ~~**No indexes on FK column**~~ — Added by migration 0028: `idx_app_user_contexts_app_user_id`, `idx_app_user_contexts_default_lookup`.
- ~~**No uniqueness guard on `is_default`**~~ — Added by migration 0028: `uq_app_user_contexts_one_default`.

---

## Open Questions

1. Should `credentials.user_id` be populated when a new direct-client agent is invited via the invite flow? They may already have an `app_users` row from legacy import — could be matched by email or `id_app_user` at invite-redeem time.
2. Should `id_app_user_context` be made NOT NULL (backfill ~3,234 NULL rows from `CAST(external_id AS INTEGER)` where possible)?
3. Is there a plan to sync `app_users` from the legacy system on an ongoing basis? → [CLM-19647](https://workflow.gabriels.net/browse/CLM-19647)
