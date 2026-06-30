# Backend Punch List (for Jeya) — unblocks the finished CRM front-ends

**Updated 2026-06-19.** Each item is a self-contained backend chunk whose
**frontend is already built and merged** on `mike/finishing-sync` — it just needs
the server side deployed. Ordered by (test-unblock value ÷ effort). Detailed specs
linked per item; this is the checklist + sequence.

API service = `crm/api` (Fastify + Drizzle, the one the app reaches on :3000 via
the tunnel). Each route is multi-tenant scoped (org_id, agent_id) + writes
`audit_events`, same as existing routes.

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

## 5. Contact-merge ↔ Recycle Bin interaction  ·  QUESTION (confirm contract) — added 2026-06-29 (Mike)
Dedup merge is live (`POST /api/contacts/:id/merge` with `{ mergeIds, fields }`, where
`fields.people` is the reconciled member roster). Need the merge ↔ restore semantics
pinned down so the dedup UX states honestly what's reversible:
- On merge, are the merged-away records (`mergeIds`) soft-deleted **whole** — each as a
  contact with its own people, so they appear in the bin as contacts with their
  additional people riding along inside (vs. extracting the people separately)?
- On `POST /contacts/:id/restore` of a merged-away record, does it come back as the
  **original separate** contact (re-surfacing the duplicate for re-detection), with the
  survivor keeping the merged-in roster — i.e. NOT re-folding the restored record's
  people into the surviving group? Confirm this is intended (standard undelete), not a
  "restore-into-survivor" reattach.
- `fields.people` contract: how are members stored on the survivor, and can a member
  carry fields beyond name/email/phone (birthday/address/status/etc.) when a standalone
  contact that has them is reconciled **into** a member? The FE sends the full reconciled
  member; confirm what the schema persists vs. drops.
Spec to write: `docs/features/contact-dedup.md` §merge-restore.

---

## Suggested sequence
**2 → 3 (gaps) → 4.** #1 is done. #2 lights up "Deleted in Google." #3 remaining gaps
(signature, SendGrid Cc/Bcc pass-through) are small. #4 has external deps, batches later.

## Not on this list (intentionally)
- No 24/7 background sync worker / push webhooks — product decision (sync on open +
  while active).
- Microsoft 365 contacts, password-reset endpoint — separate, deferred.
