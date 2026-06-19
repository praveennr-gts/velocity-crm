# Auth & Data Structure — Backend Changes (Jeya, 2026-06-19)
**For: Mike's Claude**

This doc covers the auth-layer and data-structure work Jeya shipped alongside
PR #41. None of it changes the frontend JWT shape or session contract — it
hardens the backend identity chain and adds audit infrastructure.

---

## What was changed and why

### 1. Case-insensitive email UNIQUE (`contacts.app_user`)

**Migration 0035** drops the old case-sensitive constraint `uq_agents_email`
on `public.app_user` and replaces it with a functional index:

```sql
CREATE UNIQUE INDEX uq_app_user_email ON public.app_user (lower(email));
```

**Why:** `User@example.com` and `user@example.com` were registering as two
separate accounts. The functional index enforces uniqueness case-insensitively
without changing the stored value.

---

### 2. `auth.credentials.user_id` bridge column (CLM-19636)

`auth.credentials` (the login table) now has a `user_id UUID` FK pointing to
`public.app_users` (the legacy profile mirror). This bridges the two identity
tables so the auth layer can pull `id_app_user_context` for JWT enrichment
without a brittle email JOIN at login time.

**Migration 0035** adds the column and backfills it by matching `lower(email)`.
**On invite redeem** (`AuthService.RedeemInviteAsync`), `WireUserIdAsync` is
called immediately after activation so the bridge is set for new accounts too.

**You don't need to touch this.** It's consumed internally by the .NET JWT
builder when it looks up `id_app_user_context`. The JWT claims your frontend
reads are unchanged.

---

### 3. `auth.invite_tokens` audit columns (CLM-19655)

The invite-token table now records who sent the invite and why:

| Column | Type | Notes |
|---|---|---|
| `invited_by` | UUID → `public.app_user` | The admin who created the invite |
| `org_id` | UUID → `public.organizations` | Which org the invite is for |
| `role` | text | Role being granted |
| `email` | text | The invitee's email at invite time |

**Migration 0035** adds these with `IF NOT EXISTS`. Existing tokens are
unaffected (columns nullable). `AuthService.InviteAgentAsync` now writes
all four.

---

### 4. `platform.staff_access_log`

Every time a `platform_admin` or `mls_coordinator` calls a cross-tenant
endpoint (e.g. `GET /api/organizations`), a row is written to
`platform.staff_access_log` recording `staff_id`, `target_org_id`, `action`,
`reason`, and `ip_address`.

`OrganizationsController` is the first endpoint wired to this — it logs
`action: 'organizations.search'` with the query string as reason.

**You don't interact with this directly.** It's audit infrastructure.
The `platform_role: 'mls_coordinator'` JWT claim your frontend already
reads is unchanged.

---

## JWT claims — unchanged

The token shape your frontend reads is **identical** to before:

```json
{
  "platform_role": "mls_coordinator",
  "id_app_user": "...",
  "id_app_user_context": "...",
  "id_website": 529,
  "id_account_group": "...",
  "id_account": "...",
  "id_agent": "...",
  "account_hierarchy": [...],
  "authentication_token": "..."
}
```

`platform_role` (underscore, `mls_coordinator`) replaced `roleName` (hyphen,
`mls-coordinator`) — this was already live before PR #41 and is confirmed
intact across all `velocity-nextjs` files (zero `roleName` occurrences remain).

---

## Migration files

| File | What it does |
|---|---|
| `crm/db/migrations/0031_deleted_source.sql` | Adds `contacts.deleted_source` for Recycle Bin |
| `dotnet-api/.../Migrations/0035_invite_audit_and_email_fix.sql` | All items above (case-insensitive email, credentials.user_id, invite_tokens audit columns) |

Both were applied to staging on 2026-06-19 deploy.

---

## C# files touched

| File | Change |
|---|---|
| `Auth/CredentialRepository.cs` | Added `WireUserIdAsync` |
| `Auth/ICredentialRepository.cs` | Added `WireUserIdAsync` interface method |
| `Auth/TokenRepository.cs` | `StoreInviteTokenAsync` extended with `invitedBy/orgId/role/email` |
| `Auth/ITokenRepository.cs` | Updated interface signature |
| `Auth/AuthService.cs` | Calls `WireUserIdAsync` on redeem; passes audit fields on invite |
| `Auth/PlatformStaffRepository.cs` | Added `LogAccessAsync` |
| `Auth/IPlatformStaffRepository.cs` | Added `LogAccessAsync` interface method |
| `Controllers/OrganizationsController.cs` | Injects `IPlatformStaffRepository`, logs platform staff searches |
