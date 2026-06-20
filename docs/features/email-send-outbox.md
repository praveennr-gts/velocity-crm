# Email Send & Outbox — Full Spec

**Status:** ✅ Complete — all backend gaps closed 2026-06-19 (signature persistence + Mailer outbox worker + SendGrid Cc/Bcc). Pending: DNS/SendGrid domain auth setup + server env vars.  
**Related:** [Sync Backend Handoff](sync-backend.md) §3h · [Mailer Microservice](../microservices/mailer/README.md) · [user-account-structure.md](../architecture/user-account-structure.md)

---

## Overview

This spec covers production email sending from Velocity CRM — agent-composed emails sent to contacts — plus a persistent offline outbox with retry, delivery tracking, and activity logging on confirmed send.

**Scope:** Agent-sent emails only. System notifications, drip campaigns, and other mailer queue types are out of scope for this spec (they continue to use `mailer.mail_queue` and `mailer.notification_email` as before).

---

## Architecture

```
Agent composes email in UI
        │
        ▼
POST /api/email/send  (.NET API)
        │
        ├─ Validates request
        ├─ Creates public.email_outbox row  (status = 'queued')
        └─ Returns { id, status: 'queued' }
                │
                ▼
        Mailer microservice worker
        polls email_outbox WHERE status = 'queued' AND (next_retry_at IS NULL OR next_retry_at <= now())
                │
                ├─ transport = 'sendgrid'  → @sendgrid/mail SDK  → SendGrid API
                └─ transport = 'smtp'      → nodemailer          → smtp_configs lookup
                │
                ├─ On success:   status = 'sending', sg_message_id stored
                └─ On failure:   retry_count++, next_retry_at = now() + backoff
                        │
                        ▼
        SendGrid delivery webhook  (POST /sendgrid-notifications — already exists)
                │
                ├─ 'delivered'  → status = 'sent',    sent_at = now(), log CRM activity
                ├─ 'bounce'     → status = 'bounced', error_message = bounce reason
                └─ 'dropped'    → status = 'failed',  error_message = drop reason

        SMTP path: no webhook — status moves 'sending' → 'sent' immediately after successful SMTP response
```

---

## Decisions Log

| # | Decision | Choice |
|---|---|---|
| 1 | Where does email_outbox live? | `public.email_outbox` — CRM schema, .NET API owned |
| 2 | Transport | `transport` field per row: `'sendgrid'` (default) \| `'smtp'` (per-client config). Default SMTP = platform config (`is_default = true` in `mailer.smtp_configs`) |
| 3 | From address | `From: Velocity CRM <crm@suite.gabriels.ai>`, `Reply-To: {agent.email}`. SPF/DKIM/DMARC on `suite.gabriels.ai` via SendGrid |
| 4 | Gmail Sent | CRM outbox is the record — no BCC, no Gmail API insert. UI communicates this clearly |
| 5 | Send as Gmail | SendGrid fully replaces all sending. Gmail OAuth stays for pulling contacts only |
| 6 | API ownership | `POST/GET /api/email/send` and `/api/email/outbox` in .NET API. Mailer = delivery engine only |
| 7 | Retry policy | Max 5 attempts, exponential backoff: 30s → 1m → 2m → 4m → 8m. Activity logged on confirmed delivery only |

---

## Schema

### `public.email_outbox`

Migration: `crm/db/migrations/0026_email_outbox.sql`

```sql
CREATE TABLE public.email_outbox (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id           UUID        NOT NULL REFERENCES public.organizations(id),
  agent_id         UUID        NOT NULL REFERENCES public.app_user(id),
  contact_id       UUID        NULL     REFERENCES public.contacts(id) ON DELETE SET NULL,

  -- Addressing
  to_address       TEXT        NOT NULL,
  from_address     TEXT        NOT NULL DEFAULT 'crm@suite.gabriels.ai',
  reply_to         TEXT        NULL,
  subject          TEXT        NOT NULL,
  body_html        TEXT        NOT NULL,
  body_text        TEXT        NULL,
  cc               TEXT[]      NOT NULL DEFAULT '{}',     -- migration 0032
  bcc              TEXT[]      NOT NULL DEFAULT '{}',     -- migration 0032

  -- Transport
  transport        TEXT        NOT NULL DEFAULT 'sendgrid',  -- 'sendgrid' | 'smtp' (migration 0032: was 'smtp')
  smtp_config_id   INTEGER     NULL REFERENCES mailer.smtp_configs(id),

  -- Status
  status           TEXT        NOT NULL DEFAULT 'queued', -- queued | sending | sent | bounced | failed | cancelled
  sg_message_id    TEXT        NULL,     -- SendGrid X-Message-Id for webhook correlation
  retry_count      INTEGER     NOT NULL DEFAULT 0,
  next_retry_at    TIMESTAMPTZ NULL,
  sent_at          TIMESTAMPTZ NULL,
  error_message    TEXT        NULL,

  -- Activity logging guard
  activity_logged  BOOLEAN     NOT NULL DEFAULT FALSE,

  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_email_outbox_status   CHECK (status   IN ('queued','sending','sent','bounced','failed','cancelled')),
  CONSTRAINT chk_email_outbox_transport CHECK (transport IN ('sendgrid','smtp'))
);

CREATE INDEX idx_email_outbox_org_agent   ON public.email_outbox (org_id, agent_id);
CREATE INDEX idx_email_outbox_contact     ON public.email_outbox (contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX idx_email_outbox_status      ON public.email_outbox (status, next_retry_at) WHERE status IN ('queued','sending');
CREATE UNIQUE INDEX uq_email_outbox_sg_message ON public.email_outbox (sg_message_id) WHERE sg_message_id IS NOT NULL;

CREATE TRIGGER set_email_outbox_updated_at
  BEFORE UPDATE ON public.email_outbox
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
```

**Status flow:**

```
queued
  └─ sending   (worker picks up row)
       ├─ sent       (SendGrid webhook 'delivered' / SMTP success)
       ├─ bounced    (SendGrid webhook 'bounce' — hard bounce)
       ├─ failed     (retry_count = 5, no more attempts)
       └─ queued     (transient error — next_retry_at set, worker picks up again)

cancelled        (agent cancels before worker picks up — status = 'queued' only)
```

---

## API Endpoints (.NET API)

### `POST /api/email/send`

Creates an outbox row and returns immediately. Sending is async.

**Request:**
```json
{
  "contactId": "uuid | null",
  "toAddress": "recipient@example.com",
  "subject": "Following up on 123 Main St",
  "bodyHtml": "<p>Hi Sarah...</p>",
  "bodyText": "Hi Sarah...",
  "cc": ["colleague@example.com"],
  "bcc": []
}
```

`transport` is optional — defaults to `'sendgrid'`.  
`replyTo` is set automatically to `agent.email` from the JWT.  
`fromAddress` is always `crm@suite.gabriels.ai` — not overridable by the client.

**Response `202 Accepted`:**
```json
{
  "id": "uuid",
  "status": "queued",
  "createdAt": "2026-06-18T10:00:00Z"
}
```

**Errors:**
- `400` — missing required fields
- `401` — no session
- `403` — contact does not belong to agent's org

---

### `GET /api/email/outbox`

Returns the agent's outbox, newest first.

**Query params:** `?status=sent&contactId=uuid&page=1&limit=25`

**Response:**
```json
{
  "items": [
    {
      "id": "uuid",
      "toAddress": "recipient@example.com",
      "subject": "Following up",
      "status": "sent",
      "sentAt": "2026-06-18T10:05:00Z",
      "retryCount": 0,
      "errorMessage": null,
      "createdAt": "2026-06-18T10:00:00Z"
    }
  ],
  "total": 42,
  "page": 1
}
```

---

### `DELETE /api/email/outbox/:id`

Cancels a queued email. Only valid when `status = 'queued'`.

**Response `200`:** `{ "id": "uuid", "status": "cancelled" }`  
**Error `409`:** email already sending/sent — cannot cancel

---

## Mailer Microservice Changes

### New worker: `src/queues/emailOutboxQueue.ts`

Polls `public.email_outbox` every 5s (same interval as `mail_queue`).

```
SELECT ... FROM public.email_outbox
WHERE status = 'queued'
  AND (next_retry_at IS NULL OR next_retry_at <= now())
ORDER BY created_at ASC
LIMIT 10
FOR UPDATE SKIP LOCKED
```

**Per row:**
1. Set `status = 'sending'`
2. Route by `transport`:
   - `'sendgrid'` → send via `@sendgrid/mail`, capture `sg_message_id` from response headers
   - `'smtp'` → resolve `smtp_config_id` (or `is_default = true`), send via nodemailer
3. On success (SMTP): set `status = 'sent'`, `sent_at = now()`, trigger activity log
4. On success (SendGrid): store `sg_message_id`, leave `status = 'sending'` — wait for webhook
5. On transient error: increment `retry_count`, calculate `next_retry_at`, reset `status = 'queued'`
6. On `retry_count = 5`: set `status = 'failed'`

**Backoff schedule:**

| Attempt | Delay |
|---|---|
| 1 | 30 seconds |
| 2 | 1 minute |
| 3 | 2 minutes |
| 4 | 4 minutes |
| 5 | 8 minutes → status = 'failed' |

### Updated webhook handler: `src/routes/notifications.ts`

Extend the existing `POST /sendgrid-notifications` handler to also update `public.email_outbox`:

```
On event 'delivered':
  UPDATE email_outbox SET status = 'sent', sent_at = now()
  WHERE sg_message_id = event.sg_message_id AND status = 'sending'
  → if updated and activity_logged = false: log CRM activity, set activity_logged = true

On event 'bounce' (type = 'bounce', permanent):
  UPDATE email_outbox SET status = 'bounced', error_message = event.reason
  WHERE sg_message_id = event.sg_message_id

On event 'dropped':
  UPDATE email_outbox SET status = 'failed', error_message = event.reason
  WHERE sg_message_id = event.sg_message_id
```

`activity_logged` boolean prevents duplicate activity inserts if the webhook fires more than once.

### Activity log on confirmed send

When `status` transitions to `sent`, insert into `public.activities`:

```json
{
  "type": "email_sent",
  "agent_id": "{agent_id}",
  "contact_id": "{contact_id}",
  "org_id": "{org_id}",
  "metadata": {
    "email_outbox_id": "{id}",
    "subject": "{subject}",
    "to_address": "{to_address}"
  }
}
```

---

## SendGrid Domain Authentication

One-time setup on `suite.gabriels.ai` before any SendGrid sending goes live:

1. **Domain Authentication** — add CNAME records to `suite.gabriels.ai` DNS as provided by SendGrid (Sender Authentication → Authenticate Your Domain)
2. **SPF** — SendGrid's CNAME-based setup handles this automatically
3. **DKIM** — two CNAME records added to DNS
4. **DMARC** — add `TXT _dmarc.suite.gabriels.ai` record: `v=DMARC1; p=none; rua=mailto:crm@suite.gabriels.ai` (start with `p=none` for monitoring, tighten to `p=quarantine` once volume stabilises)

---

## Environment Variables

Added to mailer `.env`:

```
SENDGRID_API_KEY=           # provided separately — production SendGrid API key
SENDGRID_FROM_EMAIL=crm@suite.gabriels.ai
SENDGRID_FROM_NAME=Velocity CRM
EMAIL_OUTBOX_POLL_MS=5000   # default 5s, same as mail_queue
EMAIL_OUTBOX_BATCH=10       # max rows per poll cycle
```

Default platform SMTP config: set via `mailer.smtp_configs` row with `is_default = true` — credentials provided separately.

---

## Implementation Checklist

### DB
- [x] Migration `0026_email_outbox.sql` — create `public.email_outbox` table
- [x] Migration `0032_email_outbox_cc_bcc.sql` — add `cc text[]`, `bcc text[]`; fix `transport` default to `'sendgrid'`
- [ ] Insert default SMTP config row in `mailer.smtp_configs` (platform credentials)

### Mailer Microservice
- [x] Add `@sendgrid/mail` dependency
- [x] `src/lib/sendgrid.ts` — thin SendGrid send wrapper (captures `sg_message_id` from response)
- [x] `src/queues/emailOutboxQueue.ts` — new worker (transport routing, retry logic, backoff, Cc/Bcc)
- [x] Update `src/routes/notifications.ts` — extend `sendgrid-notifications` webhook to update `email_outbox` + log activity
- [x] Worker wired into `src/server.ts` and `src/worker.ts` (WORKER_TYPE=outbox|all)
- [ ] Configure env vars on server (SENDGRID_API_KEY, SENDGRID_FROM_EMAIL, etc.)

### .NET API
- [x] `EmailOutboxController.cs` — `POST /api/email/send`, `GET /api/email/outbox`, `DELETE /api/email/outbox/:id`; Cc/Bcc fields; transport default `'sendgrid'`
- [x] `src/VelocityCRM.Core/Email/EmailOutbox.cs` — model + `IEmailOutboxRepository` (Cc/Bcc added)
- [x] `src/VelocityCRM.Data/Email/EmailOutboxRepository.cs` — Dapper implementation (Cc/Bcc in INSERT; `StringArrayHandler` in Program.cs)
- [x] Email signature persistence — `GET/PUT /api/email/signature` endpoint (migration 0039, EmailSignature.cs, EmailSignatureRepository.cs)
- [x] Migration `0039_email_signature.sql` — `email_signature TEXT NULL` on `public.app_user`

### DNS / SendGrid Setup
- [ ] Domain Authentication for `suite.gabriels.ai` in SendGrid dashboard
- [ ] DKIM CNAME records added to DNS
- [ ] DMARC TXT record added to DNS
- [ ] Webhook endpoint registered in SendGrid (Event Webhook → existing `/sendgrid-notifications` URL)
- [ ] Verify with SendGrid domain authentication checker

### Frontend (Mike) — DONE
- [x] Compose → `POST /api/email/send` (stop gating Send on Gmail connection)
- [x] Outbox UI → `GET /api/email/outbox`
- [x] Cancel queued email → `DELETE /api/email/outbox/:id`
- [x] Status display: queued / sending / sent / bounced / failed
- [x] Cc/Bcc fields in composer
- [x] Email signature persistence — swap `localStorage` for `GET/PUT /api/email/signature` (**endpoint now live**, wire when deploying)

---

## Open Items

| Item | Notes |
|---|---|
| Does CRM outbox status surface on the contact timeline? | Likely yes — `activity_logged` flow handles it |
| SMS equivalent outbox? | Out of scope for this spec — `mailer.sms_queue` handles SMS today |
| Per-org custom From domain | Future premium feature — SendGrid Domain Auth per org |
| Delivery status for existing `mail_queue` / `notification_email` types | Gap noted — `sg_message_id` not stored on those tables today |
