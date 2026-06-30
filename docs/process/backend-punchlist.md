# Backend Punch List (for Jeya) — unblocks the finished CRM front-ends

**Updated 2026-06-29.** Each item is a self-contained backend chunk whose
**frontend is already built and merged** on `mike/finishing-sync` — it just needs
the server side deployed. Ordered by (test-unblock value ÷ effort). Detailed specs
linked per item; this is the checklist + sequence.

API service = `crm/api` (Fastify + Drizzle, the one the app reaches on :3000 via
the tunnel). Each route is multi-tenant scoped (org_id, agent_id) + writes
`audit_events`, same as existing routes.

---

## ✅ 0. Role-based permissions system  ·  DONE — deployed 2026-06-29

Migrations 0033–0035 applied to staging. JWT now includes `permissions: string[]`.

**What was built:**
- `public.permissions` (migration 0033) — global permission key registry; `manage-mls-action-button` seeded
- `public.role_permissions` (migration 0034) — role→permission junction; initially seeded admin + owner
- `public.role_permissions` (migration 0035) — corrective: removed `manage-mls-action-button` from `owner` role (bug in 0034 seed)
- `PermissionRepository.GetKeysByRoleAsync(role)` — queries junction on login/refresh
- JWT `permissions` claim — string[] of permission keys, embedded at token issue time
- `RequirePermissionAttribute` / `PermissionRequirement` — .NET endpoint-level guards
- `hasPermission(key)` / `useHasPermission(key)` — frontend helpers in `store/crm-auth.ts`
- TopNav MLS coordinator gate refactored from dual role/permission check to `useHasPermission("manage-mls-action-button")`

**Active keys:** `manage-mls-action-button` → admin role only.
**Add new keys:** INSERT into `public.permissions`, then add rows to `public.role_permissions` — no code change needed for new keys.

---

## ✅ 1. Recycle Bin endpoints  ·  DONE — deployed 2026-06-19

All endpoints live. Frontend fully operational — bin shows real server data, Restore
and Delete-forever work end-to-end. Purge cron running (30-day retention).

**What was built** (`crm/api/src/routes/trash.ts`, migration `0031_deleted_source`):
- `GET  /contacts/trash` — soft-deleted contacts + individually-deleted sub-people,
  newest first, paged. Each item carries `deletedAt`, `deletedSource` (`crm`|`provider`).
  People items carry `kind:'person'`, `parentId`, `parentName`.
- `POST /contacts/:id/restore` — clears `deleted_at` + `deleted_source`; removes from
  dismissed blocklist by `resourceName`; logs `Task/Restored` (completed) activity.
- `DELETE /contacts/:id/permanent` — hard-delete (guard: `deleted_at IS NOT NULL`);
  idempotent 204; DB FK cascade handles people/notes.
- `POST /people/:id/restore` — restores individually-deleted group member; 404 if parent
  contact was purged.
- `DELETE /people/:id/permanent` — hard-delete soft-deleted group member.
- **Cron** (`crm/api/src/workers/trash-purge.ts`) — daily `setInterval`, hard-deletes
  contacts + people with `deleted_at` older than `TRASH_RETENTION_DAYS` (default 30).
- **Soft-delete updated** — `DELETE /contacts/:id` now sets `deleted_source='crm'` and
  logs a server-side `Task/Deleted` (completed) activity.
- **Schema** — `contacts.deleted_source text` (migration 0031), backfilled 7 rows.

Spec: **`docs/features/recycle-bin.md`**

## 2. Provider-side delete detection (incremental syncToken)  ·  MEDIUM
Unblocks "Deleted in Google." Client-side absence-guessing was removed (false
positives). The accurate signal is Google's explicit delete delta.
- Persist + use the People API **`syncToken`** so pulls are incremental; Google
  returns deleted contacts as `metadata.deleted === true`. Surface those
  resourceNames to the client (it already flags `providerRemovedAt` from an
  explicit delta) **or** flag server-side.
- Keep a full pull available for the Sync board's "Review" column (un-imported
  Google contacts) — incremental can't feed that.
- Spec: **`docs/features/sync-backend.md`** §3b (and §3d pagination).

## 3. Email send via SendGrid + offline outbox  ·  PARTIALLY DONE
Core endpoints built and deployed. Remaining gaps:
- **Email signature persistence:** composer has editable signature in `localStorage` today.
  Needs `GET/PUT /api/email/signature` endpoint so it follows the agent across devices.
- **Cc/Bcc pass-through to SendGrid:** columns + request fields added (migration 0032,
  deployed 2026-06-19) but the Mailer worker doesn't yet read them when calling SendGrid.
- **Attachments:** composer has no attach UI yet (deferred).
- **Dev tunnel:** verify `/dotnet-api/api/email/*` is reachable via Mike's SSH tunnel.
- Spec: **`docs/features/email-send-outbox.md`**

## 4. Durable provider reconnect (prod OAuth)  ·  LARGER + external dep
Today the Google token is short-lived in the browser → re-consent on expiry.
- Needs a company-owned **Google Web OAuth client** (prod project) → server-side
  auth-code flow → store refresh tokens encrypted, mint short-lived access tokens.
- Blocked on Google Cloud setup — tasks **#22 / #23**.
- Spec: **`docs/features/sync-backend.md`** §3a. Also §3g: OAuth verification + CASA
  for the restricted scopes before non-test-user production (lead-time item).

## 6. Google OAuth production setup  ·  BLOCKED — external config

Google OAuth 403 access_denied on **both** `velocity.gabriels.net` and `suite.gabriels.ai`.

**Root cause (two separate issues):**
1. OAuth consent screen is likely in **Testing** mode — limits access to ~100 explicitly added test users; any other user gets 403 immediately regardless of domain
2. Both domains may be missing from Authorized JavaScript Origins on OAuth client `775400406570-f2boftits6ib81h0gocsl7o2ig40etgc`

**Fix (Google Cloud Console — config only, no code change):**
1. OAuth consent screen → check Publishing status; if Testing, add affected users as test users (immediate fix) OR plan switch to In production (triggers Google OAuth verification — weeks)
2. OAuth 2.0 Client → add `https://velocity.gabriels.net` and `https://suite.gabriels.ai` to Authorized JavaScript Origins
3. Add corresponding callback URIs for both domains to Authorized Redirect URIs

**Tracked:** CLM-19686 (config task), CLM-19703 (FE symptom ticket under Contacts module CLM-19702)

---

## 5. Contact dedup — `fields.people` member richness  ·  BLOCKED ON FRONTEND

PR #52 (merge modal) is merged and deployed. Verified what's implemented and what isn't:

**✅ `type='merge'` activity — already implemented**
`ContactRepository.MergeLogActivity` is called inside `MergeAsync` at line 887
(`ContactRepository.cs:887`). Writes `type='merge'`, `status='completed'`,
`subject='Merged N duplicate contact(s)'` to the `activities` table in the same
transaction. The Fastify feed already renders it (enum added in PR #52). **No work needed.**

**🔴 `fields.people` roster update — blocked on frontend first**
- Backend: `fields.People` is accepted as `object?` but not written. The backend SQL
  to implement is clear — `UPDATE people SET name, email, phone1, company, title,
  birthday, address, city, state, zip WHERE id = @MemberId` — but it can't run without
  a stable row identifier per member.
- **Frontend gap (blocker):** `PersonObj` in `DuplicateCompare.tsx:59` has `id?: string`
  but it is **never populated** in the merge flow. `buildMergedPeople` and
  `buildReconciledPeople` spread member objects but never extract `p.id` from the API
  response. The merge body therefore has no `people[].id` — the backend cannot identify
  which `people` row to update without it.
- **What Mike needs to do first:** when building `PersonObj` from loaded contact data,
  populate `id` from the API response (`people[].id` is a UUID on the row). Once each
  member in `fields.people` carries its `id`, the backend update is one SQL call per row.
- **Backend implementation (ready to write once frontend unblocks):**
  ```sql
  UPDATE people
  SET name=@Name, email=@Email, phone1=@Phone1, phone1_type=@Phone1Type,
      phone2=@Phone2, phone2_type=@Phone2Type, company=@Company, title=@Title,
      birthday=@Birthday, address=@Address, city=@City, state=@State,
      zip=@Zip, country=@Country, updated_at=now()
  WHERE id=@Id AND contact_id=@SurvivorId
  ```
  Loop over `fields.People` after `MergeReassignPeople`, skip rows where `Id` is null.
  `MergeFieldsRequest.People` will need to be typed as `PersonMergeItem[]?` (not `object?`).

Spec: **`docs/features/contact-dedup.md`** · PR: #52

---

## Suggested sequence
**2 → 3 (gaps) → 4 → 6.** #0 and #1 done. #2 lights up "Deleted in Google." #3 remaining gaps
(signature, SendGrid Cc/Bcc pass-through) are small. #4 and #6 have external deps, batch later.
#5 (dedup follow-ups) can be parallelized with #2.

## Not on this list (intentionally)
- No 24/7 background sync worker / push webhooks — product decision (sync on open +
  while active).
- Microsoft 365 contacts, password-reset endpoint — separate, deferred.
