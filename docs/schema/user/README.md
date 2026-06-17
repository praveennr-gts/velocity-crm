# User & Account Structure — Schema Overview

**Module Epic:** [CLM-19633](https://workflow.gabriels.net/browse/CLM-19633) — User & Account Structure  
**Schema review task:** [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635) — User Account Schema Review

This module covers user identity, authentication, multi-context support, and authorization for Velocity CRM.

## Tables in This Module

| File | Table(s) | Purpose |
|---|---|---|
| [app_user.md](app_user.md) | `public.app_user` | Auth entity — one row per Velocity login (agents and brokers alike) |
| [app_user_contexts.md](app_user_contexts.md) | `public.app_users`, `public.app_user_contexts` | Legacy profile mirror + context rows (~43k rows each) |
| [auth_tables.md](auth_tables.md) | `auth.credentials`, `auth.refresh_tokens`, `auth.password_reset_tokens`, `auth.invite_tokens`, `auth.impersonate_tokens` | Credentials and session management |
| [user_sync_prefs.md](user_sync_prefs.md) | `public.user_sync_prefs` | Per-user sync preferences (contact push opt-in); agents and brokers both |
| [roles.md](roles.md) | *(gap — no roles/permissions tables exist yet)* | Role definitions and assignments |

> **Architecture note — no separate `agents` table:** The platform was reorganised so that all user types (agents, brokers, admins) are rows in `public.app_user`, distinguished by `record_type` (`2 = agent`, `3 = broker/admin`). There is no separate `public.agents` table. All CRM data tables (`contacts`, `activities`, `leads`, etc.) carry `agent_id UUID REFERENCES app_user(id)` — this column identifies the owning user regardless of whether they are an agent or broker.

## Identity Domain — Entity Relationships (text)

```
auth.credentials ──── agent_id (UUID FK) ──────────────────────┐
auth.refresh_tokens ── agent_id (UUID FK) ──────────────────────┤
auth.invite_tokens ─── target_app_user_id (UUID FK) ────────────┤
auth.impersonate_tokens ─ target_app_user_id (UUID FK) ─────────┤
public.user_sync_prefs ── user_id (UUID FK) ────────────────────┤
public.contacts ───────── agent_id (UUID FK) ───────────────────┤  ← agents AND brokers
public.activities ─────── agent_id (UUID FK) ───────────────────┤
public.leads ─────────── agent_id (UUID FK) ────────────────────┤
                                                                 ↓
                                                    public.app_user   (auth entity — agents & brokers)
                                                    ─────────────────────────────────────────────────
                                                    id              UUID  PK
                                                    org_id          UUID
                                                    email           TEXT
                                                    record_type     INTEGER (2=agent, 3=broker/admin)
                                                    id_app_user     INTEGER ──────────────┐
                                                    id_app_user_context INTEGER ───────────┼──┐
                                                                                           │  │
                                              integer match (no UUID FK)                  │  │
                                                                                           ↓  │
                                                    public.app_users  (legacy profile mirror) │
                                                    ─────────────────────────────            │
                                                    external_id TEXT ──CAST──► id_app_user    │
                                                    email, first_name, last_name, ...         │
                                                                                              │
                                              integer match (no UUID FK)                      │
                                                                                              ↓
                                                    public.app_user_contexts  (legacy context)
                                                    ─────────────────────────────────────────
                                                    external_id TEXT ──CAST──► id_app_user_context
                                                    id_account_group, id_account, id_agent, ...
```

> **Critical distinction:** `public.app_user` (no "s", ~3–10 rows per org) is the **Velocity auth entity** — the login record. `public.app_users` (with "s", ~43,000 rows) is the **legacy profile mirror** imported from the old platform. They are linked only by integer `id_app_user` — no UUID foreign key exists between them.

## Critical Gaps Summary

| Gap | Tables affected | Jira |
|---|---|---|
| No formal roles/permissions system | `app_user` | [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638) |
| `record_type` is an opaque integer with no type table | `app_user` | [CLM-19644](https://workflow.gabriels.net/browse/CLM-19644) |
| No `status` field (active/inactive/suspended) | `app_user` | [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635) |
| `app_user_contexts` has no UUID FK back to `app_user` | `app_user_contexts` | [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652) |
| `app_user_contexts` has no `org_id` or timestamps | `app_user_contexts` | [CLM-19652](https://workflow.gabriels.net/browse/CLM-19652) |
| No unique constraint on email within an org | `app_user` | [CLM-19635](https://workflow.gabriels.net/browse/CLM-19635) |
| No `invited_by` or org scope on invite tokens | `auth.invite_tokens` | [CLM-19655](https://workflow.gabriels.net/browse/CLM-19655) |
| No audit trail for user/admin actions | *(missing table)* | [CLM-19669](https://workflow.gabriels.net/browse/CLM-19669) |
| No route/permission mapping table | *(missing table)* | [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664) |
