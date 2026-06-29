# Role-Based Permissions System

**Status:** ✅ Live on staging — migrations 0033–0035 applied 2026-06-29
**Epic:** CLM-19638 — Permissions System
**Owner:** Jeya (DB + .NET backend)

---

## Overview

Velocity CRM uses a lightweight role-based permission system. Permissions are stored in PostgreSQL, loaded at login/refresh time, and embedded in the JWT as a `permissions: string[]` claim. No separate API call is needed to check permissions in the frontend.

---

## Database (CRM schema)

### `public.permissions`
Global reference table of system-wide permission keys. No `org_id` — permissions are platform-level.

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | `gen_random_uuid()` |
| `key` | TEXT UNIQUE | kebab-case slug, e.g. `manage-mls-action-button` |
| `description` | TEXT | Human-readable purpose |
| `created_at` | TIMESTAMPTZ | |

Migration: `0033_permissions.sql`

### `public.role_permissions`
Junction table mapping role enum values to permissions.

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | |
| `role` | TEXT | `owner` \| `admin` \| `manager` \| `agent` |
| `permission_id` | UUID FK | → `permissions.id` ON DELETE CASCADE |
| `created_at` | TIMESTAMPTZ | |

Constraints: `UNIQUE (role, permission_id)`, `CHECK (role IN ('owner','admin','manager','agent'))`
Indexes: `idx_role_permissions_role`, `idx_role_permissions_permission_id`

Migration: `0034_role_permissions.sql`

---

## Currently seeded permissions

| Key | admin | owner | manager | agent | Notes |
|-----|:-----:|:-----:|:-------:|:-----:|-------|
| `manage-mls-action-button` | ✅ | ❌ | ❌ | ❌ | Owner was incorrectly seeded in 0034; corrected by 0035 |

---

## Adding a new permission

1. Add a row to `public.permissions` via a new migration:
   ```sql
   INSERT INTO public.permissions (key, description)
   VALUES ('your-new-key', 'What this permission grants')
   ON CONFLICT (key) DO NOTHING;
   ```
2. Grant to roles via `public.role_permissions`:
   ```sql
   INSERT INTO public.role_permissions (role, permission_id)
   SELECT r.role, p.id
   FROM (VALUES ('admin')) AS r(role)
   CROSS JOIN public.permissions p
   WHERE p.key = 'your-new-key'
   ON CONFLICT DO NOTHING;
   ```
3. No code change needed — the new key automatically appears in the JWT on next login.

---

## Backend (.NET)

`PermissionRepository.GetKeysByRoleAsync(role)` queries the junction at token issue time.
The result is embedded in the JWT `permissions` claim (string array).

Protect a .NET endpoint:
```csharp
[RequirePermission("manage-mls-action-button")]
public IActionResult SomeEndpoint() { ... }
```

---

## Frontend (velocity-nextjs)

`store/crm-auth.ts` exposes two helpers:

```typescript
// Outside React (one-off check)
import { hasPermission } from '@/store/crm-auth'
if (hasPermission('manage-mls-action-button')) { ... }

// Inside React component (reactive)
import { useHasPermission } from '@/store/crm-auth'
const canManageMls = useHasPermission('manage-mls-action-button')
```

**Never hardcode role checks** (`user.role === 'admin'`) for feature gating — use `useHasPermission()`.

---

## Known issues / history

- **Migration 0034 bug:** `owner` was incorrectly seeded with `manage-mls-action-button`, causing owners to see the MLS coordinator nav. Fixed by migration 0035 (corrective DELETE). CLM-19646.
- **TopNav refactor (CLM-19646):** The dual `checkUserPermission("manage-mls-action-button") || platformRole === "mls_coordinator"` check was replaced with a single `useHasPermission("manage-mls-action-button")` call.
