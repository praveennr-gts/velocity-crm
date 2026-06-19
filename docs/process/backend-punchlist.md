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

Spec: **`docs/RECYCLE_BIN.md`**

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
