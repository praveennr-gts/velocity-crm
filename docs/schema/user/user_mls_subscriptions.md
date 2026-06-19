# public.user_mls_subscriptions

**Purpose:** Per-user MLS subscription. Stores which MLSs a BWS (registered) user has access to, along with their confirmed agent identity within each MLS. One row per `(user, MLS)` pair. Added in migration `0024_user_mls_subscriptions`.

This table is the primary data-scoping mechanism for `registered` org users — it replaces the legacy `account_hierarchy` approach, which does not apply to BWS users.

---

## Current Schema (verified against staging)

| Column | Type | Nullable | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NOT NULL | `gen_random_uuid()` | PK |
| `org_id` | UUID | NOT NULL | — | Tenant scope → `organizations(id)` |
| `user_id` | UUID | NOT NULL | — | Owner → `app_user(id)` |
| `mls_id` | TEXT | NOT NULL | — | MLS identifier (e.g. `'88'`). Selects the ES index: `listings-global-mls-{mls_id}`, `agents-global-mls-{mls_id}-v1`, `offices-global-mls-{mls_id}-v1` |
| `mls_name` | TEXT | NULL | — | Human-readable MLS name (e.g. `'REBNY'`) |
| `es_agent_id` | TEXT | NULL | — | `agents.id` from `agents-global-mls-{mls_id}-v1`. Confirmed by the user ("that's me") via ES search during registration or MLS add flow. |
| `es_office_id` | TEXT | NULL | — | `meta.mlsOfficeId` (`{mls_id}_{office_id}`) from the ES agent record. Auto-extracted from the confirmed agent record — user never enters this. |
| `is_primary` | BOOLEAN | NOT NULL | `false` | Default MLS for listings/contacts views. First MLS added is set primary. Enforced at application level. |
| `status` | TEXT | NOT NULL | `'active'` | `active` \| `pending` \| `suspended` |
| `subscribed_at` | TIMESTAMPTZ | NOT NULL | `now()` | When this MLS was first added |
| `created_at` | TIMESTAMPTZ | NOT NULL | `now()` | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | `now()` | Auto-updated by `user_mls_subscriptions_set_updated_at` trigger |

---

## Constraints & Indexes (verified against staging)

| Name | Type | Definition |
|---|---|---|
| `user_mls_subscriptions_pkey` | PRIMARY KEY | `id` |
| `fk_user_mls_subscriptions_org` | FOREIGN KEY | `org_id → public.organizations(id) ON DELETE CASCADE` |
| `fk_user_mls_subscriptions_user` | FOREIGN KEY | `user_id → public.app_user(id) ON DELETE CASCADE` |
| `uq_user_mls_subscriptions_user_mls` | UNIQUE | `(user_id, mls_id)` |
| `chk_user_mls_subscriptions_status` | CHECK | `status IN ('active', 'pending', 'suspended')` |
| `idx_user_mls_subscriptions_org_id` | INDEX | `org_id` |
| `idx_user_mls_subscriptions_user_id` | INDEX | `user_id` |
| `idx_user_mls_subscriptions_mls_id` | INDEX | `mls_id` |
| `user_mls_subscriptions_set_updated_at` | TRIGGER | `BEFORE UPDATE` — calls `set_updated_at()` |

---

## How Data Scoping Works (ES Query Pattern)

For a BWS user with a given MLS subscription row:

```
Query                          ES field to filter on
─────────────────────────────────────────────────────────
All agents in the MLS          → index: agents-global-mls-{mls_id}-v1
All offices in the MLS         → index: offices-global-mls-{mls_id}-v1
This user's own listings       → agents.id = es_agent_id in listings-global-mls-{mls_id}
This user's office listings    → meta.mlsOfficeId = es_office_id in listings-global-mls-{mls_id}
This user's office agents      → meta.mlsOfficeId = es_office_id in agents-global-mls-{mls_id}-v1
```

---

## Relationships

| Related table | Join | Direction |
|---|---|---|
| `public.organizations` | `this.org_id → organizations.id` | Tenant scope |
| `public.app_user` | `this.user_id → app_user.id` | Owning user |

---

## API Endpoints (to be implemented)

| Method | Path | Description |
|---|---|---|
| `GET` | `/mls-subscriptions` | List all MLS subscriptions for the current user |
| `POST` | `/mls-subscriptions` | Add a new MLS subscription (with ES agent search + confirm) |
| `PUT` | `/mls-subscriptions/:mlsId` | Update subscription (e.g. re-confirm agent identity) |
| `DELETE` | `/mls-subscriptions/:mlsId` | Remove an MLS subscription |
| `PUT` | `/mls-subscriptions/:mlsId/primary` | Set as primary MLS |

---

## Known Gaps

- **`is_primary` not DB-enforced** — there is no constraint guaranteeing exactly one primary row per user. A bad write could leave zero or multiple primary rows. A partial unique index `WHERE is_primary = true` is the recommended fix: `CREATE UNIQUE INDEX ON user_mls_subscriptions (user_id) WHERE is_primary = true`. No ticket yet.
- **No `es_agent_id` required constraint** — `es_agent_id` is nullable; a subscription without a confirmed agent ID has limited utility. Consider NOT NULL once the agent search flow is mandatory. No ticket yet.
- **No MLS metadata table** — `mls_name` is a free-text field stored per-subscription row. A shared `mls` lookup table (id, name, state, coverage) would be cleaner and prevent drift. No ticket yet.

---

## Open Questions

1. Should `es_agent_id` become NOT NULL once the registration flow enforces agent confirmation?
2. Should `is_primary` be enforced at DB level with a partial unique index?
3. Should there be a shared `mls` lookup table for MLS metadata (name, state, active/inactive)?
