# public.organizations

**Purpose:** The top-level tenant entity. Every piece of CRM data — contacts, activities, users, MLS subscriptions — is scoped to an org via `org_id`. One row per client (direct business agreement) or per registered broker/brokerage (BWS self-registration).

---

## Current Schema (verified against staging)

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `external_id` | TEXT | NULL | — | UNIQUE — legacy identifier from the old platform |
| `name` | TEXT | NOT NULL | — | Organization / brokerage display name |
| `client_type` | TEXT | NOT NULL | `'direct'` | `direct` \| `registered` — see Client Types below |
| `subscription_status` | TEXT | NULL | — | `trial` \| `active` \| `suspended` \| `cancelled` — meaningful for `registered` orgs only |
| `registered_at` | TIMESTAMPTZ | NULL | — | When the BWS org was self-created. NULL for `direct` clients. |
| `id_account_group` | INTEGER | NULL | — | Legacy: affinity account group ID. `815` for BWS/registered orgs (placeholder). |
| `id_website` | INTEGER | NULL | — | Legacy: affinity website ID |
| `es_url` | TEXT | NULL | — | Elasticsearch cluster URL for this org |
| `es_listings_alias` | TEXT | NULL | — | ES alias for listings index |
| `es_offline_alias` | TEXT | NULL | — | ES alias for offline/draft listings |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `now()` | Auto-updated by `organizations_set_updated_at` trigger |

---

## Client Types

| Value | Description | `id_account_group` | `account_hierarchy` on users |
|---|---|---|---|
| `direct` | Onboarded via business agreement. Dedicated MLS feed/file. We manage setup. | Client-specific (e.g. `42`) | Used — slash-separated path |
| `registered` | Self-registered via BWS registration page. Global MLS data. Fully self-serve. | `815` (placeholder) | Not used |

---

## Constraints & Indexes (verified against staging)

| Name | Type | Definition |
|---|---|---|
| `organizations_pkey` | PRIMARY KEY | `id` |
| `organizations_external_id_key` | UNIQUE | `external_id` |
| `idx_organizations_client_type` | INDEX | `client_type` |
| `chk_organizations_client_type` | CHECK | `client_type IN ('direct', 'registered')` |
| `chk_organizations_subscription_status` | CHECK | `subscription_status IS NULL OR subscription_status IN ('trial', 'active', 'suspended', 'cancelled')` |
| `organizations_set_updated_at` | TRIGGER | `BEFORE UPDATE` — calls `set_updated_at()` |

---

## Relationships

`organizations` is the root of all tenant-scoped data. Almost every table has an `org_id UUID REFERENCES organizations(id) ON DELETE CASCADE`. Key direct references:

| Related table | Join | Notes |
|---|---|---|
| `public.app_user` | `app_user.org_id → this.id` | Users in this org |
| `public.user_mls_subscriptions` | `user_mls_subscriptions.org_id → this.id` | MLS subscriptions (BWS) |
| `public.contacts` | `contacts.org_id → this.id` | CRM contacts |
| `public.activities` | `activities.org_id → this.id` | CRM activities |
| `public.leads` | `leads.org_id → this.id` | CRM leads |
| `public.social_posts` | `social_posts.org_id → this.id` | Social studio posts |
| `auth.refresh_tokens` | `refresh_tokens.org_id → this.id` | Session org context |
| `public.user_sync_prefs` | `user_sync_prefs.org_id → this.id` | Sync preferences |

---

## Known Gaps

- **No `website_domain` or `subdomain` column** — no way to map an incoming request hostname to an org for per-tenant branding (needed for the login page tenant branding feature). No ticket yet.
- **`es_url`, `es_listings_alias`, `es_offline_alias` purpose unclear** — these exist on the table but their usage in the codebase needs verification. For BWS/registered orgs, the ES index is determined by the MLS ID in `user_mls_subscriptions`, not by these columns. No ticket yet.
- **No `subscription_plan` or billing FK** — for registered orgs, there is no record of which plan they're on or billing information. Will be needed when BWS billing is implemented. No ticket yet.
- **No `owner_user_id`** — no FK to the org's primary admin/owner. No ticket yet.

---

## Proposed Changes

*DB team: fill this section in on your review branch (`db/schema-user`).*

---

## Open Questions

1. Should `es_url`, `es_listings_alias`, `es_offline_alias` be kept, documented, or removed for BWS orgs?
2. When BWS billing is implemented, should subscription data live on `organizations` or in a separate `subscriptions` table?
3. Should there be an `owner_user_id UUID FK` pointing to the primary admin of the org?
