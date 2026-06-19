# User Account Structure — Application Guide

**Status:** Current state documented; roles/permissions formal system pending  
**Related:** [BWS Onboarding](bws-onboarding.md) · [app_user schema](../schema/user/app_user.md) · [organizations schema](../schema/organizations.md) · [user_mls_subscriptions schema](../schema/user/user_mls_subscriptions.md)

---

## Overview

Velocity CRM supports two ways a user comes to the platform:

| Path | Client type | Who creates the account |
|---|---|---|
| **Direct** | `organizations.client_type = 'direct'` | Admin (us) activates user from `Cache_Agent` list |
| **BWS / Self-registered** | `organizations.client_type = 'registered'` | User registers on the registration page |

Every user — regardless of path — ends up as a row in `public.app_user` and authenticates via the same JWT flow. The difference is in how the account is created, what data source backs their listings/agents/offices, and which scoping mechanism applies.

---

## 1. Registration Flow (BWS — Registered Clients)

### Step-by-step

```
Landing Page
    │
    ▼
Registration Form
    ├─ Name (first + last)          [required]
    ├─ Email                        [required — must be unique per org]
    ├─ Phone                        [required]
    ├─ Password                     [required]
    ├─ Role: Agent / Broker         [required — sets record_type]
    ├─ MLS Selection                [required — one or more]
    │       └─ For each MLS selected:
    │              ES Agent Search (name or email)
    │              User confirms "that's me"
    │              System stores agents.id + office ID
    └─ Terms of Service acceptance  [required — stamps tos_accepted_at]
         │
         ▼
    Account Created
    ├─ New organizations row (client_type = 'registered')
    ├─ New app_user row (status = 'pending_verification')
    ├─ New auth.credentials row (email_verified = false)
    ├─ New user_mls_subscriptions rows (one per MLS)
    └─ Email verification token created → email sent
         │
         ▼
    User clicks verification link
    ├─ auth.email_verification_tokens.used_at = now()
    ├─ auth.credentials.email_verified = true
    ├─ app_user.email_verified_at = now()
    └─ app_user.status = 'active'
         │
         ▼
    Instant Access → /dashboard
```

### MLS Agent ID Resolution

Instead of manually entering an MLS agent ID, the user:
1. Selects an MLS from the list
2. Searches by name or email against `agents-global-mls-{MLSID}-v1` in Elasticsearch
3. Confirms their record from the results ("that's me")
4. The system stores `es_agent_id` (the `agents.id` from that ES record) and auto-extracts `es_office_id` (`meta.mlsOfficeId`)

This can be repeated for each MLS the user subscribes to.

### Post-Registration: MLS Integration Page

After registration, users can add or remove MLSs via the **MLS Integration** page (`/mlsintegration`). Each addition goes through the same ES agent search and confirmation flow.

---

## 2. Direct Client Onboarding

Direct clients are onboarded by Gabriels staff through a business agreement. The flow:

```
Business Agreement Signed
    │
    ▼
Affinity website created → IdWebsite, IdAccountGroup assigned (client-specific, NOT 815)
    │
    ▼
MLS access granted → dedicated ES index created per client
    │
    ▼
Accounts created in Affinity → Account hierarchy built (type 1→5: AccountGroup / Company / Office / Agent)
    │
    ▼
Cache_Agent table refreshed daily from Affinity → shows unregistered agents
    │
    ▼
Admin user (Company-level) logs in → sees User Management page
    │
    ├─ Admin clicks Register/Activate on an agent row
    │
    ▼
Account created (atomic):
    ├─ app_user row (status = 'active', account_hierarchy populated from Affinity)
    ├─ auth.credentials row (email_verified = true — pre-verified by onboarding)
    └─ Queue_EmailNotification entry → mailer sends welcome email
```

Key distinctions vs BWS:
- `account_hierarchy` is populated (e.g. `/1/42/86/`) — used for data scoping
- `id_account_group`, `id_website`, `id_account`, `id_agent` populated from Affinity
- No email verification step — admin-activated accounts are `active` immediately
- Data comes from dedicated ES indices, not global MLS indices

---

## 3. User Account Lifecycle

### Status transitions (`app_user.status`)

```
[Registration page]
        │
        ▼
pending_verification ──── verify email ───► active
                                               │
                                               ├── admin suspends ──► suspended ──── admin reinstates ──► active
                                               │
                                               └── soft-delete ──► deleted_at IS NOT NULL (row kept)

[Admin invite flow]
        │
        ▼
invited ──── accept invite ──► active
```

| Status | Who | Access |
|---|---|---|
| `pending_verification` | BWS users only | Blocked — must verify email first |
| `active` | All users | Full access per role/permissions |
| `suspended` | Any user (admin action) | Blocked — must be reinstated |
| `invited` | Any user (invite flow) | Blocked — must accept invite |

> `direct` client users are always created with `status = 'active'`. The `pending_verification` gate only applies to `registered` org users.

---

## 4. Authentication & Session

### JWT Flow

```
POST /api/auth/login (Fastify)
    │
    ├─ Validate email + password against auth.credentials
    ├─ Load app_user row + org
    ├─ Load app_user_contexts (available contexts for this user)
    │
    ▼
JWT issued — payload includes:
    ├─ sub: app_user.id (UUID)
    ├─ orgId: org.id
    ├─ agentId: app_user.id (same — used by Fastify routes)
    ├─ idAppUser: app_user.id_app_user (legacy integer — used by legacy microservices)
    ├─ idAppUserContext: active context integer
    ├─ recordType: app_user.record_type
    └─ permissions: string[] from active context's roles
```

### Context

Every login operates under a **context** — one row in `public.app_user_contexts`. A context represents a user acting under a specific account/role combination. Users can have multiple contexts (e.g. same person managing multiple offices).

- `id_app_user_context` is the primary context identifier in the JWT
- Switching contexts → POST `/auth/switch-context` → new JWT issued
- Context carries: `id_account_group`, `id_account`, `id_agent`, `account_hierarchy`, and role/permissions

### Fastify API Scoping

Every Fastify route reads `req.scope` from the JWT:
- `req.scope.orgId` — tenant filter on every query
- `req.scope.agentId` — user filter (= `app_user.id`)
- `req.scope.idAppUser` — passed to legacy microservices

---

## 5. Roles & Permissions

### Role column (`app_user.role`)

**Migration 0027** introduced the formal role system. Every `app_user` row has a `role` TEXT column:

| Role | Who | Backend capabilities |
|------|-----|---------------------|
| `owner` | Org creator / primary broker | Full org access + user management + invite + impersonate |
| `admin` | Designated admin (e.g. office manager appointed by owner) | Same as owner except cannot delete org |
| `manager` | Team lead with elevated visibility | All contacts/leads within their team(s); cannot manage users |
| `agent` | Standard user | Own contacts, listings, activities, social posts only |

**Backfill from `record_type`:**
- `record_type = 3` (broker/admin) → `role = 'owner'`
- `record_type = 1` (mls-coordinator) → `role = 'admin'`
- `record_type = 2` (agent) / `record_type = 4` (virtual) → `role = 'agent'`

`record_type` is preserved for legacy microservice interop but is **deprecated** — all new code reads `role`. It will be dropped in a future migration once the legacy mailer/microservices are updated.

### JWT claim

`role` is now a first-class JWT claim alongside `sub`, `org_id`, etc.:

```json
{ "sub": "...", "org_id": "...", "role": "owner", "record_type": "3", ... }
```

ASP.NET JWT validation maps `role` → `ClaimTypes.Role` so `[Authorize(Roles = "owner,admin")]` works natively.

### .NET API authorization policies

| Policy | Allowed roles |
|--------|--------------|
| `[Authorize(Roles = "owner")]` | owner only |
| `[Authorize(Policy = "RequireAdmin")]` | owner, admin |
| `[Authorize(Policy = "RequireManager")]` | owner, admin, manager |
| `[Authorize]` (base) | all authenticated users |

### Teams (`public.teams` + `public.team_members`)

Optional sub-org grouping for multi-office brokerages. Solo agents and small teams don't need this.

- Each org can have 0..N teams (offices, branches, etc.)
- A user can belong to multiple teams
- `is_lead = true` grants manager-level data visibility within that team

**Teams API endpoints** (`/api/teams`):

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/teams` | any | List org teams |
| POST | `/api/teams` | RequireAdmin | Create team |
| GET | `/api/teams/{id}` | any | Team + members |
| PATCH | `/api/teams/{id}` | RequireAdmin | Rename team |
| DELETE | `/api/teams/{id}` | RequireAdmin | Delete team |
| GET | `/api/teams/{id}/members` | any | List members |
| POST | `/api/teams/{id}/members` | RequireAdmin | Add member |
| DELETE | `/api/teams/{id}/members/{userId}` | RequireAdmin | Remove member |
| PATCH | `/api/teams/{id}/members/{userId}/lead` | RequireAdmin | Set/unset team lead |
| GET | `/api/teams/mine` | any | Teams current user belongs to |

### mls-coordinator (special nav role)

A user with `role_name = 'mls-coordinator'` (legacy string field; `role = 'admin'` in new system) sees a stripped-down navigation — only the MLS Integration page is shown. This gate is enforced in the frontend via the `role_name` claim.

### Permission key system (frontend)

Nav items carry a `permissionKey` string evaluated via `isUserAuthorized(userContext, permissionKey)`. Currently this checks the user's active context roles array from the legacy admin API. The formal permission keys table (mapping keys to roles) is the **next gap** — see Section 7.

---

## 6. Page Access Map

Access rules by new role. `owner` always satisfies `admin`; `admin` always satisfies `manager`.

| Page / Route | agent | manager | admin | owner | mls-coordinator | Notes |
|---|---|---|---|---|---|---|
| `/dashboard` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/contacts` | ✅ | ✅ | ✅ | ✅ | ❌ | manager sees team contacts |
| `/contacts/inbox` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/contacts/calendar` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/listings` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/mylistingmanagernew` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/enterlisting` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/inactivelistingmanager` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/marketing/social` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/agentmanager` | ❌ | ❌ | ✅ | ✅ | ❌ | RequireAdmin |
| `/officemanager` | ❌ | ❌ | ✅ | ✅ | ❌ | RequireAdmin |
| `/teamsmanager` | ❌ | ❌ | ✅ | ✅ | ❌ | RequireAdmin |
| `/mlsintegration` | ✅ | ✅ | ✅ | ✅ | ✅ | All + mls-coordinator |
| `/mlsdashboard` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/myaccount` | ✅ | ✅ | ✅ | ✅ | ✅ | |
| `/website` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/supportservice` | ✅ | ✅ | ✅ | ✅ | ❌ | |
| `/help` | ✅ | ✅ | ✅ | ✅ | ✅ | |

> Access rules above are the target state. Frontend enforcement is currently via the permission key system (legacy). Migrating page gates from `record_type` checks to `role` claims is a frontend task for Mike.

### Header Navigation Groups

```
TopNav (agent / manager / admin / owner):
├─ Contacts ──────────────────── List · Grid · Active Clients · Sync · Inbox · Calendar
├─ Marketing ─────────────────── Social Media · Video Production · Email Campaigns
├─ Websites
├─ Company ───────────────────── My Listings · Agents† · Teams† · Offices† · MLS Integration
├─ Account ───────────────────── My Account · Admin Users · Payment · Terms · Log Out
└─ Help ──────────────────────── Support Services · Tooltips · Help Guide · Feedback

† Requires role = admin or owner (currently enforced via permission keys)

TopNav (mls-coordinator only):
└─ MLS Integration
└─ Log Out
```

---

## 7. Remaining Gaps

### Permission key → role mapping (frontend)

The frontend currently checks the legacy `isUserAuthorized(userContext, permissionKey)` using the admin API's roles/permissions array. This needs to be updated to read the `role` JWT claim directly. Until that's done, page-level access still depends on the old system.

**Target:** Mike updates nav guards to read `session.user.role` instead of `session.user.currentContext.roles[].permissions`.

### Granular permission keys (future)

The four roles (`owner`, `admin`, `manager`, `agent`) cover most use cases. If fine-grained permission control is needed in the future (e.g. an agent who can manage listings but not contacts), a permission key table can be layered on:

| Key | Min role | Description |
|-----|----------|-------------|
| `contacts:read` | agent | View contacts |
| `contacts:write` | agent | Create/edit contacts |
| `listings:write` | agent | Enter/edit listings |
| `agents:manage` | admin | Manage org users |
| `teams:manage` | admin | Manage teams |
| `users:invite` | admin | Send invite emails |
| `users:suspend` | owner | Suspend/reinstate users |
| `mls:manage` | agent | Add/remove MLS subscriptions |

This is not currently needed — the role column is sufficient for all current page gates.

### Direct client → BWS migration

All existing direct clients must eventually be migrated to the BWS registration model:
1. Create `organizations` row (client_type = 'registered')
2. Map agents via global ES lookup (by email or legacy IdAgent)
3. Create `user_mls_subscriptions` rows
4. Migrate CRM records (contacts, leads, activities) to new `org_id`
5. Map `account_hierarchy` types → roles; map offices → teams
6. Send password-reset emails to activate users in the new system

See [BWS Onboarding Architecture](bws-onboarding.md) for the full data model.

### Jira

- [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638) — Roles/permissions formal system *(migration 0027 — done)*
- [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664) — Route/permission mapping table *(frontend task for Mike)*

---

## 8. Data Scoping

### Direct clients (account_hierarchy)

Data queries filter by `account_hierarchy` — a slash-delimited path stored on `app_user` and populated from Affinity:

```
/815/42/86/    → AccountGroup / Company / Office (agent scoped to this office)
/815/42/       → AccountGroup / Company (broker sees all offices under company)
```

An agent sees only their own data; a broker sees all data under their company/offices based on the hierarchy path.

### Registered (BWS) clients (user_mls_subscriptions)

No `account_hierarchy`. Data scoping is done via ES index relationships:

```
user_mls_subscriptions.mls_id      → which ES index to query
user_mls_subscriptions.es_agent_id → filter agent's own listings (agents.id in listing index)
user_mls_subscriptions.es_office_id → filter office listings/agents (meta.mlsOfficeId)
```

An agent sees their own listings (by `es_agent_id`) and office listings (by `es_office_id`). A broker sees all agents and listings within their subscribed MLSs.

---

## 9. Migration Path (Direct → Registered)

Direct clients can migrate to the BWS/registered model:

1. `organizations.client_type` updated to `'registered'` (or new org created)
2. Admin user gets new `app_user` row with appropriate status
3. User adds their MLS(s) via the MLS Integration page
4. If MLS data is in global MLS indices → they're on the new structure immediately
5. `account_hierarchy` and `id_account_group`/`id_website` become unused (can be NULLed)

---

## 10. Open Items & Next Steps

| Item | Priority | Notes |
|---|---|---|
| Formal roles/permissions DB tables | High | CLM-19638 — prerequisite for extensible page access |
| Route/permission mapping table | High | CLM-19664 — tie page URLs to permission keys in DB |
| `is_primary` DB enforcement on MLS subscriptions | Medium | Partial unique index needed |
| `uq_agents_org_email` cleanup | Low | Duplicate of `uq_app_user_org_lower_email`; case-sensitive one should be dropped |
| Registration page backend implementation | High | POST /auth/register endpoint; email verification send; MLS subscription creation |
| Password reset endpoint | High | Documented as stub in PR #39 — needs `POST /api/auth/forgot-password` |
| Per-tenant login branding | Low | Needs pre-auth org lookup by hostname |
