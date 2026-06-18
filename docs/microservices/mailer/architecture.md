# Mailer — Architecture & Data Flows

## Component map

```
┌──────────────────────────────────────────────────────────────────────┐
│  Velocity Mailer  (port 3002)                                        │
│                                                                      │
│  ┌──────────────────┐   ┌────────────────────────────────────────┐  │
│  │  Express server  │   │  Scheduler (setInterval jobs)          │  │
│  │                  │   │                                        │  │
│  │  /send-email     │   │  ProcessEmailOutbox      5s            │  │
│  │  /send-sms       │   │  ProcessMailQueue        5s            │  │
│  │  /ses-notif.     │   │  ProcessSMSQueue         10s           │  │
│  │  /sendgrid-notif.│   │  ProcessSMSNotifQueue    15s           │  │
│  │  /track/*        │   │  ProcessNotifQueue       5s            │  │
│  │  /unsubscribe/*  │   │  ProcessMessageQueue     15s           │  │
│  │  /lead-routing/* │   │  ProcessDripQueue        10s           │  │
│  │  /task-review/*  │   │  ProcessLeadRouting      30s           │  │
│  │  /health         │   │  ProcessAEProjectRouting 60s           │  │
│  └──────────────────┘   │  ProcessLeadCompliance   5m            │  │
│                         │  ProcessTestimonials     60s           │  │
│                         │  ProcessFollowUpNotif.   30m           │  │
│                         └────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
          │                             │
          ▼                             ▼
  ┌──────────────┐             ┌──────────────────┐
  │  PostgreSQL  │             │  External APIs   │
  │  mailer.*    │             │                  │
  │  public.*    │             │  SendGrid        │
  └──────────────┘             │  Twilio SMS      │
                               │  Nodemailer SMTP │
                               └──────────────────┘
```

## Data flows

### 1. Agent-sent email (`public.email_outbox`)

An agent composes an email in the CRM UI. The .NET API owns enqueueing; the Mailer owns delivery.

```
CRM UI
  │  POST /api/email/send
  ▼
.NET API (EmailOutboxController)
  │  validates contact ownership
  │  resolves agent email → reply_to
  │  INSERT public.email_outbox  status='queued'
  │  returns 202 { id, status: 'queued' }
  ▼
public.email_outbox  (status: queued)
  │
  │  Mailer emailOutboxQueue polls every 5s
  │  SELECT … WHERE status='queued' … FOR UPDATE SKIP LOCKED
  │  UPDATE status='sending'
  │
  ├─ transport='sendgrid'
  │   │  sendViaSendGrid() → SendGrid API
  │   │  store sg_message_id
  │   │  status stays 'sending'
  │   │
  │   │  SendGrid Event Webhook  POST /sendgrid-notifications
  │   │    event='delivered'  → status='sent', INSERT activity, activity_logged=true
  │   │    event='bounce'     → status='bounced'
  │   │    event='dropped'    → status='failed'
  │   │
  │   └─ On error: retry up to 5 times (30s→1m→2m→4m→8m), then status='failed'
  │
  └─ transport='smtp'
      │  sendMail() via nodemailer
      │  status='sent' immediately
      │  INSERT activity (sent confirmed)
      └─ On error: same retry/backoff logic
```

### 2. Notification email (`mailer.notification_email`)

System-triggered emails: lead assigned, password reset, routing confirmations, etc.

```
CRM app  (enqueueNotification call / legacy API)
  │  INSERT mailer.notification_email  status=0
  ▼
notificationQueueWorker  polls every 5s
  │  SELECT … WHERE status=0 … FOR UPDATE SKIP LOCKED
  │  UPDATE status=3 (processing)
  │  resolve template by (id_notification_type | id_account | id_account_group)
  │  enrich context (contacts, listings, activities via CRM DB)
  │  render Mustache subject + body
  │  INSERT mailer.mail_queue
  │  UPDATE status=10 (enqueued to mail_queue)
  ▼
mailQueueWorker  polls every 5s
  │  SELECT … WHERE status=0 … FOR UPDATE SKIP LOCKED
  │  sendMail() via nodemailer (SMTP config from id 1 by default)
  │  UPDATE status=1 (sent)  or  status=-1 (failed)
  ▼
mailer.notification_email  status=1
```

### 3. Drip campaign (`mailer.drip_email_queue`)

Bulk campaign emails with per-contact Mustache rendering and click tracking.

```
CRM API  enqueues to mailer.drip_email_queue  status=0
  │
  ▼  Phase 1 — backlog build (claimOneDripBacklog)
dripEmailQueueWorker  polls every 10s
  │  SELECT … WHERE status=0 AND (scheduled_at IS NULL OR scheduled_at <= now())
  │  UPDATE status=3 (Preparing)
  │  GET /internal/drip-contacts from CRM API (filters: ids, statuses, tags, lead types)
  │  dedupe by email — first contact gets IncludeCCBCC=true
  │  inject click-tracking URLs into body (once, persisted to DB)
  │  INSERT mailer.drip_email_contacts (one row per contact)
  │  UPDATE status=2 (Processing), contacts_total=N
  │
  ▼  Phase 2 — per-contact send (claimOneDripContact)
  │  SELECT … FROM drip_email_contacts WHERE status=0 AND parent status=2
  │  render Mustache per contact (first contact → attach CC/BCC)
  │  INSERT mailer.campaign_emails (tracking row)
  │  INSERT mailer.mail_queue (with validation_guid)
  │  when all contacts processed → UPDATE drip_email_queue status=10 (Sending)
  │
  ▼  mail_queue worker delivers each email
drip_email_queue  status=1 (Sent) when all mail_queue rows are sent
```

### 4. SMS (`mailer.sms_queue` / `sms_notification_queue`)

```
POST /send-sms  or  CRM enqueues directly
  │  INSERT mailer.sms_queue  status=0
  ▼
smsQueueWorker  polls every 10s (batch ≤ 5, Twilio rate limit)
  │  formatPhoneE164(to_phone_number)
  │  sendSms() via Twilio
  │  UPDATE status=1 (sent) or -1 (failed)
  ▼
mailer.sms_queue  status=1

Broadcast SMS:  mailer.sms_notification_queue → same worker path
```

### 5. Message dispatcher (`mailer.message_queue`)

Routes an agent notification via email or SMS based on the agent's preference.

```
CRM / lead-routing  INSERT mailer.message_queue
  │  message_via: 10=email, 20=SMS, 30=either
  ▼
messageQueueWorker  polls every 15s
  │  look up agent contact details via legacy mailer.agents table
  │  message_via=10 → INSERT mail_queue
  │  message_via=20 → INSERT sms_queue
  │  UPDATE status=1 (sent)
```

### 6. Email tracking

```
Drip template has URLs rewritten to:
  /track/{validationGuid}/click/{base64url}

  GET /track/:guid/open.gif   → 1×1 transparent GIF, INSERT email_tracking action='open'
  GET /track/:guid/click/:url → INSERT email_tracking action='click', redirect to decoded URL
  GET /track/:guid/mk-automation → INSERT email_tracking action='open' (marketing automation)
```

### 7. Unsubscribe

```
Footer link → /unsubscribe/{verificationCode}
  GET  → render Mustache unsubscribe form (company vs. agent scope)
  POST → INSERT mailer.email_unsubscribes (unique on contact_email + id_agent)
```

## Transport decision

```
Is transport = 'sendgrid'?
  Yes → sendViaSendGrid() → delivery confirmation via webhook
  No  → resolve SMTP config:
          smtp_config_id provided → load that row from mailer.smtp_configs
          smtp_config_id = null   → load row WHERE is_default = true (id=1, SendGrid SMTP)
        sendMail() via nodemailer → immediate confirmation
```

## Activity logging rules

| Event | When logged | How |
|-------|-------------|-----|
| Agent-sent email via SendGrid | On webhook `delivered` event | INSERT `public.activities` type=email |
| Agent-sent email via SMTP | Immediately on SMTP success | INSERT `public.activities` type=email |
| Duplicate prevention | `activity_logged = true` flag | Checked before INSERT; set after INSERT |

## Retry policy (email_outbox)

| Attempt | Delay before retry |
|---------|-------------------|
| 1 | 30 seconds |
| 2 | 1 minute |
| 3 | 2 minutes |
| 4 | 4 minutes |
| 5 | 8 minutes |
| > 5 | status = 'failed', no more retries |

Formula: `30 × 2^(retryCount − 1)` seconds.
