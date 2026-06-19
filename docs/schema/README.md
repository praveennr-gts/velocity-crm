# Schema Documentation — Velocity CRM

This folder is the canonical written record of the database schema as it stands today. It exists so that the database team can review current state, identify gaps, and propose structural changes through a standard PR process — before any migration is written.

## Structure

```
docs/schema/
├── README.md                  ← This file
├── organizations.md           ← public.organizations (tenant root)
├── user/                      ← User identity, auth, roles, permissions, MLS subscriptions
│   ├── README.md              ← ERD overview and table relationships
│   ├── app_user.md            ← public.app_user (auth entity — agents & brokers)
│   ├── app_user_contexts.md   ← public.app_users + public.app_user_contexts (legacy)
│   ├── auth_tables.md         ← auth.credentials, refresh_tokens, invite_tokens, email_verification_tokens, etc.
│   ├── user_sync_prefs.md     ← public.user_sync_prefs (contact push opt-in)
│   ├── user_mls_subscriptions.md ← public.user_mls_subscriptions (BWS MLS access)
│   └── roles.md               ← roles/permissions (gap — tables not yet designed)
└── migrations/                ← Proposed SQL for review (not the migration runner)
    └── user/
        └── (DB team adds proposed .sql files here during review)
```

Modules to be added as work progresses: `listings/`, `contacts/`, `leads/`, `social/`.

## How to Propose a Schema Change

1. **Branch off `develop`:**
   ```bash
   git checkout develop && git pull origin develop
   git checkout -b db/schema-<module>    # e.g. db/schema-user
   ```

2. **Edit the relevant MD file** — fill in the `## Proposed Changes` section with your proposal. Include column names, types, constraints, and indexes. Be specific.

3. **Optionally add a proposed SQL file** in `docs/schema/migrations/<module>/`:
   ```
   docs/schema/migrations/user/001_add_user_status.sql
   ```
   This file is for review discussion only — not for the migration runner. The numbered migration goes in `dotnet-api/src/VelocityCRM.Data/Migrations/` only after the proposal is approved.

4. **Open a PR** targeting `develop`. Notify Jeya (project lead) for review.

5. **After approval**, Jeya will assign the migration implementation. The implementer will create the numbered migration file and update the schema MD to reflect the new current state.

## Branch Naming

| Scope | Format | Example |
|---|---|---|
| Schema review proposal | `db/schema-<module>` | `db/schema-user` |
| Migration implementation | `feature/db/<description>` | `feature/db/add-user-status` |

## What Goes Here vs. What Goes in the Migration Runner

| `docs/schema/` | `dotnet-api/.../Migrations/` |
|---|---|
| Current schema description (human-readable) | Applied SQL files (machine-executed) |
| Proposed changes for review | Approved and version-numbered migrations |
| Known gaps linked to Jira tickets | Source of truth for what is in production |
| Proposed SQL for discussion | Final SQL that actually runs |

## Table File Template

Every table MD follows this structure:

1. **Purpose** — one paragraph, what this table owns
2. **Current Schema** — columns table (name | type | nullable | default | notes)
3. **Constraints & Indexes** — named constraints, FK relationships, indexes
4. **Relationships** — links to related table files
5. **Known Gaps** — each item linked to its Jira ticket
6. **Proposed Changes** — DB team fills this section on their review branch
7. **Open Questions** — decisions needed before a migration can be written
