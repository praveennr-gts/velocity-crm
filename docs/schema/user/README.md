# User & Account Structure — Schema Overview

**Module Epic:** [CLM-19633](https://workflow.gabriels.net/browse/CLM-19633) — User & Account Structure  
**Schema review task:** [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635) — User Account Schema Review

This module covers user identity, authentication, multi-context support, authorization, and MLS subscriptions for Velocity CRM.

---

## Tables in This Module

| File | Table(s) | Purpose |
|---|---|---|
| [app_user.md](app_user.md) | `public.app_user` | Auth entity — one row per Velocity login (agents and brokers alike) |
| [app_user_contexts.md](app_user_contexts.md) | `public.app_users`, `public.app_user_contexts` | Legacy profile mirror + context rows (~43k rows each) |
| [auth_tables.md](auth_tables.md) | `auth.credentials`, `auth.refresh_tokens`, `auth.password_reset_tokens`, `auth.invite_tokens`, `auth.impersonate_tokens`, `auth.email_verification_tokens` | Credentials, session management, and all token-based flows |
| [user_sync_prefs.md](user_sync_prefs.md) | `public.user_sync_prefs` | Per-user contact sync preferences (push opt-in) |
| [user_mls_subscriptions.md](user_mls_subscriptions.md) | `public.user_mls_subscriptions` | Per-user MLS subscriptions (BWS/registered users) — ES data scoping |
| [roles.md](roles.md) | `app_user.role`, `public.teams`, `public.team_members` | Role column, team grouping, team membership |

The tenant root table is documented separately: [organizations.md](../organizations.md)

---

> **Architecture note — no separate `agents` table:** All user types (agents, brokers, admins) are rows in `public.app_user`, distinguished by `role` (`owner|admin|manager|agent` — migration 0027). The legacy `record_type` integer is deprecated. Every CRM data table carries `agent_id UUID REFERENCES app_user(id)`.

> **Two client types — `direct` vs `registered`:** Direct clients are onboarded by us with dedicated MLS feeds and use `account_hierarchy` for data scoping. Registered (BWS) clients self-register, use global MLS ES indices, and are scoped via `user_mls_subscriptions`. See [organizations.md](../organizations.md) and [BWS Onboarding](../../architecture/bws-onboarding.md).

---

## Identity Domain — Entity Relationships

```
auth.credentials ──────────────── app_user_id (UUID FK) ──────────────────┐
auth.refresh_tokens ──────────── app_user_id (UUID FK) ──────────────────┤
auth.password_reset_tokens ───── app_user_id (UUID FK) ──────────────────┤
auth.invite_tokens ──────────── app_user_id (UUID FK) ──────────────────┤
auth.impersonate_tokens ──────── target_app_user_id (UUID FK) ──────────┤
auth.email_verification_tokens ─ user_id (UUID FK) ─────────────────────┤
public.user_sync_prefs ─────────── user_id (UUID FK) ────────────────────┤
public.user_mls_subscriptions ──── user_id (UUID FK) ────────────────────┤
public.contacts ─────────────────── agent_id (UUID FK) ──────────────────┤  ← agents AND brokers
public.activities ──────────────── agent_id (UUID FK) ──────────────────┤
public.leads ───────────────────── agent_id (UUID FK) ──────────────────┤
                                                                          ↓
                                                   public.app_user   (auth entity — agents & brokers)
                                                   ──────────────────────────────────────────────────
                                                   id              UUID  PK
                                                   org_id          UUID  FK → organizations
                                                   email           TEXT
                                                   status          TEXT  ('active'|'pending_verification'|'suspended'|'invited')
                                                   role            TEXT  ('owner'|'admin'|'manager'|'agent')  ← NEW
                                                   record_type     INTEGER (DEPRECATED — use role)
                                                   email_verified_at  TIMESTAMPTZ
                                                   tos_accepted_at    TIMESTAMPTZ
                                                   last_login_at      TIMESTAMPTZ
                                                   id_app_user     INTEGER ──────────────┐
                                                                                          │
                                             integer match (no UUID FK)                  │
                                                                                          ↓
                                                   public.app_users  (legacy profile mirror)
                                                   ─────────────────────────────────────
                                                   external_id TEXT ──CAST──► id_app_user

public.user_mls_subscriptions ─── user_id (UUID FK) → app_user
                                   mls_id TEXT ──────────────────────────► ES index: agents-global-mls-{mls_id}-v1
                                   es_agent_id TEXT ─────────────────────► agents.id in that index
                                   es_office_id TEXT ────────────────────► meta.mlsOfficeId in that index

public.teams ────────────────────── org_id (UUID FK) → organizations
public.team_members ─────────────── team_id (UUID FK) → teams
                                    user_id (UUID FK) → app_user
                                    is_lead BOOLEAN   ── manager-level visibility over team
```

> **Critical distinction:** `public.app_user` (no "s", ~3–10 rows per org) is the **Velocity auth entity**. `public.app_users` (with "s", ~43,000 rows) is the **legacy profile mirror**. They are linked only by integer `id_app_user` — no UUID FK.

---

## Critical Gaps Summary

| Gap | Tables affected | Jira | Status |
|---|---|---|---|
| ~~No formal roles/permissions system~~ | `app_user` | [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638) | ✅ Fixed — migration 0027 |
| ~~`record_type` is an opaque integer~~ | `app_user` | [CLM-19644](https://workflow.gabriels.net/browse/CLM-19644) | ✅ Fixed — `role` column replaces it |
| Frontend permission keys not updated to use `role` | nav/routes | [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664) | Open — Mike |
| `app_user_contexts` has no UUID FK back to `app_user` | `app_user_contexts` | [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652) | Open |
| `app_user_contexts` has no `org_id` or timestamps | `app_user_contexts` | [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652) | Open |
| No `invited_by` or org scope on invite tokens | `auth.invite_tokens` | [CLM-19655](https://workflow.gabriels.net/browse/CLM-19655) | Open |
| No audit trail for user/admin actions | *(missing table)* | [CLM-19669](https://workflow.gabriels.net/browse/CLM-19669) | Open |
| No route/permission mapping table | *(missing table)* | [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664) | Open |
| ~~No `status` field~~ | `app_user` | [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635) | ✅ Fixed — migration 0023 |
| ~~No unique constraint on email within org~~ | `app_user` | [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635) | ✅ Fixed — migration 0023 |
| ~~No `last_login_at` timestamp~~ | `app_user` | [CLM-19659](https://workflow.gabriels.net/browse/CLM-19659) | ✅ Fixed — migration 0023 |
