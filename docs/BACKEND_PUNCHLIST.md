# Backend Punch List (for Jeya) — unblocks the finished CRM front-ends

**Updated 2026-06-18.** Each item is a self-contained backend chunk whose
**frontend is already built and merged** on `mike/finishing-sync` — it just needs
the server side deployed. Ordered by (test-unblock value ÷ effort). Detailed specs
linked per item; this is the checklist + sequence.

API service = `crm/api` (Fastify + Drizzle, the one the app reaches on :3000 via
the tunnel). Each route is multi-tenant scoped (org_id, agent_id) + writes
`audit_events`, same as existing routes.

---

## 1. Recycle Bin endpoints  ·  SMALL  ·  do first
Frontend live now; bin shows empty + Restore/Delete-forever no-op until these exist.
Soft-delete already works (`DELETE /contacts/:id` sets `deleted_at`; lists filter
`isNull`). Add:
- `GET  /contacts/trash` — list `deleted_at IS NOT NULL`, return contact shape +
  `deletedAt`, newest first, paged (`from`/`to`), include `people`.
- `POST /contacts/:id/restore` — clear `deleted_at` (+ `people`/`contact_notes`
  set in the same delete) **and remove from the dismissed blocklist by
  `resourceName`** so it rejoins sync. 404 if not a soft-deleted row.
- `DELETE /contacts/:id/permanent` — hard delete (guard: only if `deleted_at IS NOT
  NULL`), cascade people/notes. Idempotent.
- **Cron**: daily job hard-deleting rows with `deleted_at` older than **30 days**
  (window = config constant); log count purged.
- **Sub-people in the bin (restore re-attaches to the group).** Deleting a group
  member soft-deletes a `people` row (`people.deleted_at`). The bin should list
  those too: `GET /contacts/trash` returns soft-deleted **people** as well, each
  with its `parentId` + parent name (the UI shows "from <Group>" and routes
  Restore/Delete by kind). Add `POST /people/:id/restore` (clear `deleted_at` →
  re-attaches to the still-present parent contact) and
  `DELETE /people/:id/permanent`. If the parent contact is itself gone/purged,
  restore should fail gracefully.
- **Log Delete & Restore as activities (server-side).** On soft-delete write a
  `Deleted` activity; on restore write a `Restored` activity (both server-side so
  they persist + can't double-log). This makes the contact's **Last Action** read
  "Deleted" / "Restored" natively and shows the Deleted→Restored history in the
  Activity tab once restored. (The bin currently *derives* "Deleted {date}" from
  `deleted_at` for display; this makes it a real activity.)
- **Recover already-deleted test contacts.** During frontend testing some real
  contacts were soft-deleted (e.g. "DDDD") and can't be restored client-side (no
  endpoint yet). Once `restore` is live they can be recovered through the UI — or
  clear their `deleted_at` directly now if Mike wants them back sooner. To find
  them: `SELECT id, name, deleted_at FROM contacts WHERE deleted_at IS NOT NULL`
  (org/agent-scoped).
- Spec: **`docs/RECYCLE_BIN.md`**

## 2. Provider-side delete detection (incremental syncToken)  ·  MEDIUM
Unblocks "Deleted in Google." Client-side absence-guessing was removed (false
positives). The accurate signal is Google's explicit delete delta.
- Persist + use the People API **`syncToken`** so pulls are incremental; Google
  returns deleted contacts as `metadata.deleted === true`. Surface those
  resourceNames to the client (it already flags `providerRemovedAt` from an
  explicit delta) **or** flag server-side.
- Keep a full pull available for the Sync board's "Review" column (un-imported
  Google contacts) — incremental can't feed that.
- Spec: **`docs/SYNC_BACKEND_HANDOFF.md`** §3b (and §3d pagination).

## 3. Email send via SendGrid + offline outbox  ·  LARGER
Composer currently sends via the Gmail stand-in only. Production send is
server-side.
- `POST /email/send` → enqueue `email_outbox` (queued→sending→sent/failed) → send
  via **SendGrid**; `GET /email/outbox` (+ cancel/retry); delivery/bounce webhooks;
  log the CRM "Sent" activity only on confirmed `sent`.
- **2 decisions needed (Mike + Jeya):** (a) does SendGrid fully replace the Gmail
  "send-as" path? (b) From-domain / sender strategy (shared verified domain w/
  Reply-To, vs per-agent sender).
- Spec: **`docs/EMAIL_SEND_OUTBOX.md`** (superseded by Jeya's
  `docs/team/mike-email-send-outbox.md` on develop — backend now built).
- **Frontend wiring DONE** (composer → `/api/email/send`, Outbox UI →
  `/api/email/outbox`, cancel queued). Remaining backend/ops gaps from that pass:
  - **Cc/Bcc:** the composer sends `cc: string[]` / `bcc: string[]` but the spec's
    `POST /api/email/send` + `email_outbox` schema have no cc/bcc. Add request
    fields + columns + pass to SendGrid. (Today the .NET binder ignores them.)
  - **transport default conflict:** Decision #2 + API text say default `sendgrid`,
    but the schema column + request example say `smtp`. Client omits `transport`
    so the backend default wins — confirm which it should be.
  - **Is the .NET email API reachable via the dev tunnel?** (`/dotnet-api/api/email/*`)
    Needed to test even the queued path locally.
  - **Email signature persistence:** the composer inserts an editable signature
    (SignatureEditor), stored in `localStorage` today. Add a per-agent signature
    field (agent profile or a `GET/PUT /api/email/signature`) so it follows the
    agent across devices. Frontend reads/writes `lib/crm/emailSignature` — swap
    its storage for the endpoint when ready.
  - **Attachments:** composer has no attach UI yet (deferred) — `POST /email/send`
    + `email_outbox` have no attachment field. Needed before attachments ship.

## 4. Durable provider reconnect (prod OAuth)  ·  LARGER + external dep
Today the Google token is short-lived in the browser → re-consent on expiry.
- Needs a company-owned **Google Web OAuth client** (prod project) → server-side
  auth-code flow → store refresh tokens encrypted, mint short-lived access tokens.
- Blocked on Google Cloud setup — tasks **#22 / #23**.
- Spec: **`docs/SYNC_BACKEND_HANDOFF.md`** §3a. Also §3g: OAuth verification + CASA
  for the restricted scopes before non-test-user production (lead-time item).

---

## Suggested sequence
**1 → 2 → 3 → 4.** #1 is small and unblocks the Recycle Bin Mike is testing today.
#2 lights up "Deleted in Google." #3 and #4 are larger and have decisions/external
deps, so they batch later.

## Not on this list (intentionally)
- No 24/7 background sync worker / push webhooks — product decision (sync on open +
  while active).
- Microsoft 365 contacts, password-reset endpoint — separate, deferred.
