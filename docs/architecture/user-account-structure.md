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

## 5. Roles & Permissions — Current State

### record_type (primary differentiation)

| Value | Role | Capabilities |
|---|---|---|
| `2` | Agent | Manages own contacts, listings, activities, social posts |
| `3` | Broker / Admin | All agent capabilities + user management, office/team management, full org data access |

This is currently the only hard role split in the application. There is no formal permissions table.

### mls-coordinator (special nav role)

A user with `role_name = 'mls-coordinator'` sees a **stripped-down navigation** — only the MLS Integration page is shown. All other nav items are hidden. This is the only role-name-based nav gate currently implemented.

### Permission Key System (frontend)

Nav items and page sections carry a `permissionKey` string, evaluated via:

```ts
isUserAuthorized(userContext, permissionKey)
// Checks userContext.CurrentContext.Roles[].Permissions against the key
// Empty string = available to all authenticated users
```

Permissions come from the user's active context roles (`app_user_contexts` → roles → permissions array). However, the **formal roles/permissions tables do not yet exist** in the Velocity DB — this is a known gap.

---

## 6. Page Access Map (Current State)

| Page / Route | All authenticated | Agent only | Broker/Admin | mls-coordinator | Notes |
|---|---|---|---|---|---|
| `/dashboard` | ✅ | — | — | ❌ | |
| `/contacts` | ✅ | — | — | ❌ | |
| `/contacts/inbox` | ✅ | — | — | ❌ | |
| `/contacts/calendar` | ✅ | — | — | ❌ | |
| `/listings` | ✅ | — | — | ❌ | |
| `/mylistingmanagernew` | ✅ | — | — | ❌ | |
| `/enterlisting` | ✅ | — | — | ❌ | |
| `/inactivelistingmanager` | ✅ | — | — | ❌ | |
| `/marketing/social` | ✅ | — | — | ❌ | |
| `/agentmanager` | — | — | ✅ | ❌ | Broker/Admin only |
| `/officemanager` | — | — | ✅ | ❌ | Broker/Admin only |
| `/teamsmanager` | — | — | ✅ | ❌ | Broker/Admin only |
| `/mlsintegration` | — | — | — | ✅ | All users, but primary purpose for BWS users and mls-coordinator |
| `/mlsdashboard` | ✅ | — | — | ❌ | |
| `/myaccount` | ✅ | — | — | ✅ | |
| `/website` | ✅ | — | — | ❌ | |
| `/supportservice` | ✅ | — | — | ❌ | |
| `/help` | ✅ | — | — | ✅ | |

> **Note:** The table above reflects current code behavior. Many of these access rules are implicit (not formally enforced by a DB-backed permission system). The formal roles/permissions system is a pending gap — see Section 7 below.

### Header Navigation Groups

```
TopNav (all authenticated users):
├─ Contacts ──────────────────── List · Grid · Active Clients · Sync · Inbox · Calendar
├─ Marketing ─────────────────── Social Media · Video Production · Email Campaigns
├─ Websites
├─ Company ───────────────────── My Listings · Agents* · Teams* · Offices* · MLS Integration
├─ Account ───────────────────── My Account · Admin Users · Payment · Terms · Log Out
└─ Help ──────────────────────── Support Services · Tooltips · Help Guide · Feedback

* Hidden for Agent (record_type = 2); visible for Broker/Admin (record_type = 3)
  [Note: this restriction is currently enforced via permission keys, not directly via record_type]

TopNav (mls-coordinator only):
└─ MLS Integration
└─ Log Out
```

---

## 7. Roles & Permissions — Proposed (Gap)

The current `record_type` + permission key approach is not extensible. The formal system should include:

### Proposed DB additions

```sql
-- Role definitions per org
CREATE TABLE public.roles (
  id          UUID  PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID  NOT NULL REFERENCES organizations(id),
  name        TEXT  NOT NULL,           -- 'agent' | 'broker' | 'admin' | 'mls-coordinator' | custom
  permissions TEXT[] NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_roles_org_name UNIQUE (org_id, name)
);

-- User ↔ Role assignment
CREATE TABLE public.user_roles (
  id        UUID  PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id    UUID  NOT NULL REFERENCES organizations(id),
  user_id   UUID  NOT NULL REFERENCES app_user(id),
  role_id   UUID  NOT NULL REFERENCES roles(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_roles UNIQUE (user_id, role_id)
);
```

### Proposed permission keys

| Key | Scope | Description |
|---|---|---|
| `contacts:read` | — | View contacts |
| `contacts:write` | — | Create/edit contacts |
| `listings:read` | — | View listings |
| `listings:write` | — | Enter/edit listings |
| `agents:manage` | Broker/Admin | View and manage agents |
| `offices:manage` | Broker/Admin | View and manage offices |
| `teams:manage` | Broker/Admin | View and manage teams |
| `social:post` | — | Publish social posts |
| `mls:manage` | — | Add/remove MLS subscriptions |
| `users:invite` | Broker/Admin | Invite new users to the org |
| `users:suspend` | Admin | Suspend/reinstate users |

### Jira

- [CLM-19638](https://workflow.gabriels.net/browse/CLM-19638) — Roles/permissions formal system
- [CLM-19664](https://workflow.gabriels.net/browse/CLM-19664) — Route/permission mapping table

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
