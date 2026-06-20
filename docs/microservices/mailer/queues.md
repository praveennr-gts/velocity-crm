# Mailer — Queue Workers & Scheduled Jobs

All workers use `SELECT … FOR UPDATE SKIP LOCKED` so multiple processes can poll the same table safely without duplicate processing.

---

## Email Outbox Worker

**Source:** `src/queues/emailOutboxQueue.ts`  
**Table:** `public.email_outbox`  
**Poll interval:** `EMAIL_OUTBOX_POLL_MS` (default 5 s)  
**Batch size:** `EMAIL_OUTBOX_BATCH` (default 10)

### Status flow

```
queued
  │  worker picks up row (next_retry_at IS NULL OR next_retry_at <= now())
  │  UPDATE status='sending'
  │
  ├─ transport='sendgrid'
  │    sendViaSendGrid() → sg_message_id stored
  │    status stays 'sending' (webhook confirms delivery)
  │    On webhook 'delivered'  → status='sent', sent_at, INSERT activity
  │    On webhook 'bounce'     → status='bounced'
  │    On webhook 'dropped'    → status='failed'
  │
  ├─ transport='smtp'
  │    sendMail() via nodemailer
  │    On success → status='sent', sent_at, INSERT activity immediately
  │
  └─ On any send error
       retry_count++
       next_retry_at = now() + backoff
       status='queued'
       If retry_count >= 5 → status='failed'
```

### Retry backoff

| Attempt | Delay |
|---------|-------|
| 1st retry | 30 s |
| 2nd retry | 1 min |
| 3rd retry | 2 min |
| 4th retry | 4 min |
| 5th retry | 8 min |
| > 5 | `status='failed'` |

Formula: `30 × 2^(retryCount − 1)` seconds.

### Activity logging

- Logged only on confirmed send (`sent` transition), never at enqueue time.
- `activity_logged` boolean prevents duplicate inserts on SendGrid webhook replay.
- SMTP logs immediately; SendGrid logs when `delivered` webhook fires.

---

## Mail Queue Worker

**Source:** `src/queues/mailQueue.ts`  
**Table:** `mailer.mail_queue`  
**Poll interval:** `MAIL_QUEUE_POLL_MS` (default 5 s)  
**Batch size:** `MAX_EMAILS_PER_BATCH` (default 10)

### Status codes

| Code | Meaning |
|------|---------|
| 0 | Ready |
| 2 | Processing |
| 1 | Sent |
| −1 | Failed |
| −100 | Validation error |

### Flow

```
mail_queue status=0
  UPDATE status=2
  resolve SMTP config (smtp_config_id → smtp_configs WHERE legacy_id=N; null → SMTP_* env vars)
  sendMail() via nodemailer
  On success:
    UPDATE status=1, processed_at
    if drip_email_id → decrement drip_email_queue.contacts_total
    if notification_email_id → UPDATE notification_email status=1
  On failure:
    UPDATE status=-1, error_message
```

---

## SMS Queue Worker

**Source:** `src/queues/smsQueue.ts`  
**Tables:** `mailer.sms_queue`, `mailer.sms_notification_queue`  
**Poll interval:** `SMS_QUEUE_POLL_MS` (default 10 s)  
**Batch size:** `MAX_SMS_PER_BATCH` (default 20); Twilio rate limit caps at 5 concurrent

### Status codes

| Code | Meaning |
|------|---------|
| 0 | Ready |
| 2 | Processing |
| 1 | Sent |
| −1 | Failed |

### Flow

```
sms_queue / sms_notification_queue  status=0
  formatPhoneE164(to_phone_number)   — normalise to +1XXXXXXXXXX
  sendSms() via Twilio
  UPDATE status=1  or  status=-1
```

---

## Notification Queue Worker

**Source:** `src/queues/notificationQueue.ts`  
**Table:** `mailer.notification_email`  
**Poll interval:** `NOTIFICATION_QUEUE_POLL_MS` (default 5 s)  
**Concurrency:** 5 parallel, batch up to 10

### Status codes

| Code | Meaning |
|------|---------|
| 0 | Ready |
| 3 | Processing |
| 10 | Enqueued to mail_queue |
| 1 | Sent |
| −1 | Failed |

### Template resolution

Template is looked up by `(id_notification_type, id_account, id_account_group)` with fallback chain:

1. Exact `(type, account, account_group)` match
2. `(type, account, 0)` — org-wide override
3. `(type, 0, 0)` — global default

Resolved templates are cached in-memory for 5 minutes.

### Notification type 100

Type `100` is handled directly by the app and skipped by the mailer worker.

### Context enrichment

The worker merges `notification_data` JSONB with additional fields resolved from the DB (contacts, listings, activities, lead details) to build the Mustache render context.

---

## Drip Email Worker

**Source:** `src/queues/dripEmailQueue.ts`  
**Tables:** `mailer.drip_email_queue`, `mailer.drip_email_contacts`  
**Poll interval:** `DRIP_QUEUE_POLL_MS` (default 10 s)

### Two-phase processing

**Phase 1 — Backlog build (`claimOneDripBacklog`)**

```
drip_email_queue status=0, (scheduled_at IS NULL OR scheduled_at <= now())
  UPDATE status=3 (Preparing)
  GET /internal/drip-contacts from CRM API
    filters: id_contacts, id_status_groups, id_tag_groups, id_lead_type_groups, id_contact_type_groups
  dedupe by email — first contact in list gets IncludeCCBCC=true (attaches CC/BCC)
  inject click-tracking URLs (once, persisted back to drip_email_queue.body)
  INSERT mailer.drip_email_contacts (one row per contact)
  UPDATE status=2, contacts_total=N
```

**Phase 2 — Per-contact send (`claimOneDripContact`)**

```
drip_email_contacts status=0 AND parent drip_email_queue status=2
  render Mustache template with per-contact data
  INSERT mailer.campaign_emails (tracking row with validation_guid)
  INSERT mailer.mail_queue (body=rendered HTML, validation_guid)
  UPDATE drip_email_contacts status=1
  when all contacts done → UPDATE drip_email_queue status=10 (Sending)
```

When all `mail_queue` rows for the campaign are delivered: `drip_email_queue status=1` (Sent).

### Status codes — `drip_email_queue`

| Code | Meaning |
|------|---------|
| 0 | ReadyToProcess |
| 3 | Preparing (building contact backlog) |
| 2 | Processing (sending per-contact) |
| 10 | Sending (all enqueued to mail_queue) |
| 1 | Sent |
| −1 | Failed |

---

## Message Queue Worker

**Source:** `src/queues/messageQueue.ts`  
**Table:** `mailer.message_queue`  
**Poll interval:** 15 s

### `message_via` codes

| Code | Meaning |
|------|---------|
| 10 | Email |
| 20 | SMS |
| 30 | Either (falls back to email) |

---

## Scheduled Jobs

All jobs run in the same process as the HTTP server via `setInterval` in `src/scheduler.ts`. Each job has a random start stagger (0–5 s) to avoid thundering-herd at startup.

| Job name | Function | Interval |
|----------|----------|----------|
| `ProcessEmailOutbox` | `drainEmailOutboxQueue` | 5 s |
| `ProcessMailQueue` | `drainMailQueue` | 5 s |
| `ProcessNotifQueue` | `drainNotificationQueue` | 5 s |
| `ProcessSMSQueue` | `drainSmsQueue` | 10 s |
| `ProcessDripQueue` | `drainDripQueue` | 10 s |
| `ProcessSMSNotificationQueue` | `processSmsNotificationQueue` | 15 s |
| `ProcessMessageQueue` | `processMessageQueue` | 15 s |
| `ProcessLeadRouting` | `processLeadRouting` | 30 s |
| `ProcessAEProjectRouting` | `processAEProjectRouting` | 60 s |
| `ProcessTestimonials` | `processTestimonials` | 60 s |
| `ProcessLeadCompliance` | `processLeadCompliance` | 5 min |
| `ProcessFollowUpNotifications` | `processFollowUpNotifications` | 30 min |

### `ProcessLeadCompliance`

Expires unacknowledged lead routing requests older than 24 hours. Updates `mailer.lead_routing` rows where `status=0` and `created_at < now() - 24h`.

### `ProcessFollowUpNotifications`

Queries CRM API for stale contacts (no activity in N days per agent config). Enqueues `id_notification_type=15` (RequestForLeadUpdate) notifications.
