# Velocity Mailer Microservice

Node 20 + TypeScript 5 + Express 4 + PostgreSQL. Handles all outbound email, SMS, notifications, drip campaigns, lead routing, and delivery tracking for Velocity CRM.

No Redis. No BullMQ. All queues are PostgreSQL polling loops using `SELECT FOR UPDATE SKIP LOCKED`.

---

## Entry points

| Command | What it runs |
|---|---|
| `npm start` | `dist/server.js` — HTTP server + all workers in-process |
| `npm run start:worker` | `dist/worker.js` — workers only, no HTTP (for horizontal scaling) |
| `npm run dev` | `ts-node src/server.ts` — development with ts-node |
| `npm run dev:worker` | `ts-node src/worker.ts` — worker-only in development |

Default port: **3001** (override with `PORT`).

In `worker.ts`, set `WORKER_TYPE` to run a subset:

| `WORKER_TYPE` | Workers started |
|---|---|
| `mail` | mail queue |
| `sms` | SMS queue |
| `notification` | notification queue |
| `drip` | drip email queue |
| `outbox` | email outbox queue |
| `all` (default) | all of the above + scheduled jobs |

---

## Queue workers

All workers use `setTimeout`-based polling (not `setInterval`) — next poll starts only after the current batch finishes, preventing overlap.

### `mail_queue` → SMTP

- **Table:** `mailer.mail_queue`
- **Poll interval:** 5 s (`MAIL_QUEUE_POLL_MS`)
- **Batch size:** 10 (`MAX_EMAILS_PER_BATCH`)
- **Transport:** SMTP via nodemailer → `mailer.smtp_configs`
- **Status:** `0` ready → `2` processing → `1` sent / `-1` failed / `-100` SMTP error
- **After send:** `postSendHook()` updates campaign, drip, and notification tracking tables

### `notification_email` → `mail_queue`

- **Table:** `mailer.notification_email`
- **Poll interval:** 5 s (`NOTIFICATION_QUEUE_POLL_MS`)
- **Batch size:** 5 (concurrency-limited)
- **Transport:** builds and enriches template → enqueues row into `mail_queue` (not a direct sender)
- **Template resolution:** account-specific → group default → global default (5-min TTL cache)
- **Types:** 22 notification types (SignUp, PasswordReset, NewLead, LeadRoutingConfirmation, ListingShowingFeedback, etc.)
- **Config:** `NOTIFICATION_SMTP_CONFIG_ID` (default `1`), `REDIRECT_EMAIL_ADDRESS` (dev redirect)

### `email_outbox` → SendGrid or SMTP

- **Table:** `public.email_outbox`
- **Poll interval:** 5 s (`EMAIL_OUTBOX_POLL_MS`)
- **Batch size:** 10 (`EMAIL_OUTBOX_BATCH`)
- **Transport:** routed per row via `transport` column
  - `sendgrid` → `@sendgrid/mail` SDK → awaits delivery confirmation via SendGrid webhook
  - `smtp` → nodemailer → marks `sent` immediately on SMTP response
- **Retry:** exponential backoff — 30 s → 1 min → 2 min → 4 min → 8 min, max 5 attempts then `failed`
- **Activity logging:** on confirmed `delivered` webhook only (`activity_logged` guard prevents duplicates)
- **Cancel window:** rows can be cancelled while `status = 'queued'` via `DELETE /api/email/outbox/{id}`

See [`docs/microservices/mailer/README.md`](../../docs/microservices/mailer/README.md) and [`docs/team/mike-email-send-outbox.md`](../../docs/team/mike-email-send-outbox.md) for the full API + frontend wiring spec.

### `sms_queue` → Twilio

- **Table:** `mailer.sms_queue`
- **Poll interval:** 10 s (`SMS_QUEUE_POLL_MS`)
- **Batch size:** 20 (`MAX_SMS_PER_BATCH`), concurrency 5 (Twilio rate limit)
- **Transport:** Twilio REST API via `lib/sms.ts`
- **Also handles:** inbound SMS replies, lead routing acknowledgments, URL shortening

### `drip_email` → `mail_queue`

- **Table:** `mailer.drip_email` (and related campaign tables)
- **Poll interval:** 10 s (`DRIP_QUEUE_POLL_MS`)
- **Transport:** builds email content → enqueues into `mail_queue` for delivery

---

## Scheduled jobs

Started by `startScheduledJobs()`. Each job has a random stagger (0–5 s) on first run to avoid thundering herd at startup.

| Job | Interval |
|---|---|
| ProcessSMSNotificationQueue | 15 s |
| ProcessMessageQueue | 15 s |
| ProcessLeadRouting | 30 s |
| ProcessAEProjectRouting | 60 s |
| ProcessLeadCompliance | 5 min |
| ProcessTestimonials | 60 s |
| ProcessFollowUpNotifications | 30 min |

---

## HTTP routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | DB connectivity check |
| POST | `/sendgrid-notifications` | SendGrid delivery webhook (delivered, bounce, dropped, spam, unsubscribe) |
| POST | `/sms` | Twilio inbound SMS webhook |
| GET | `/track/:id` | Click tracking redirect |
| GET | `/unsubscribe` | Unsubscribe flow |
| POST | `/lead-routing/confirm` | Lead routing confirmation |
| POST | `/staff-routing/confirm` | Staff routing confirmation |
| POST | `/task-review` | Task review webhook |
| POST | `/send-email` | Internal direct send (not the CRM outbox path) |

CRM outbox API (`POST /api/email/send`, `GET /api/email/outbox`, `DELETE /api/email/outbox/{id}`) lives in the **.NET API** — this service is the delivery engine only.

---

## Environment variables

```env
# Server
PORT=3001
NODE_ENV=development
LOG_LEVEL=info

# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/velocity
DB_POOL_MAX=10

# SMTP
NOTIFICATION_SMTP_CONFIG_ID=1        # row id in mailer.smtp_configs (default platform config)
REDIRECT_EMAIL_ADDRESS=dev@gabriels.net   # dev-only: redirects all outbound email here

# SendGrid
SENDGRID_API_KEY=
SENDGRID_FROM_EMAIL=crm@suite.gabriels.ai
SENDGRID_FROM_NAME=Velocity CRM

# Twilio
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=

# CRM API (internal calls)
CRM_API_URL=http://localhost:3000
CRM_INTERNAL_TOKEN=

# Worker poll intervals (ms)
MAIL_QUEUE_POLL_MS=5000
NOTIFICATION_QUEUE_POLL_MS=5000
EMAIL_OUTBOX_POLL_MS=5000
SMS_QUEUE_POLL_MS=10000
DRIP_QUEUE_POLL_MS=10000

# Worker batch sizes
MAX_EMAILS_PER_BATCH=10
MAX_SMS_PER_BATCH=20
EMAIL_OUTBOX_BATCH=10

# Misc
URL_SHORTENER_ENDPOINT=
```

---

## Key source files

```
src/
  server.ts           — HTTP entry: mounts routes + starts all workers
  worker.ts           — Worker-only entry (no HTTP)
  config.ts           — All config with env-var defaults
  scheduler.ts        — Scheduled jobs (setInterval-based)
  db.ts               — pg pool
  logger.ts           — pino logger

  queues/
    mailQueue.ts        — SMTP mail queue worker
    notificationQueue.ts — Notification builder → mail_queue
    emailOutboxQueue.ts  — Agent email outbox (SendGrid + SMTP)
    smsQueue.ts         — Twilio SMS worker
    dripEmailQueue.ts   — Drip campaign worker
    messageQueue.ts     — Message queue processor

  lib/
    smtp.ts             — nodemailer wrapper
    sendgrid.ts         — @sendgrid/mail wrapper (captures sg_message_id)
    sms.ts              — Twilio wrapper
    phone.ts            — Phone number validation/formatting
    template.ts         — Mustache template loader

  routes/
    notifications.ts    — SendGrid webhook handler
    sms.ts              — Twilio inbound webhook
    tracking.ts         — Click tracking
    unsubscribe.ts      — Unsubscribe flow
    leadRouting.ts      — Lead + AE routing confirmation
    taskReview.ts       — Task review webhook
    sendEmail.ts        — Internal direct send

  jobs/
    followUp.ts         — Follow-up notification processor
    testimonials.ts     — Testimonial scheduler
```
