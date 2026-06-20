# Mailer — Email Transport & Environment Config

## Overview

The Mailer handles two distinct email flows, each with its own queue table and delivery path:

| Flow | Queue table | Who inserts | Purpose |
|---|---|---|---|
| **System mail** | `mailer.mail_queue` | .NET API (`MailerQueueEmailService`) | Auth emails — verify, reset, invite |
| **Agent outbox** | `public.email_outbox` | .NET API (email composer) | Agent-composed emails to contacts |

---

## SMTP Config Resolution

### System mail (`mail_queue`)

All rows inserted by `MailerQueueEmailService` carry `smtp_config_id = NULL`. The worker calls `sendMail()` with no config ID, which triggers the env-var path in `src/lib/smtp.ts`:

```
smtp_config_id = NULL
  └─► resolveConfig(undefined)
        └─► !legacyId → true
              └─► systemConfigFromEnv()   ← reads SMTP_* env vars, zero DB query
```

No database query for SMTP credentials — secrets live only in the env file.

### Agent outbox (`email_outbox`)

Each row has a `transport` column:

```
transport = 'sendgrid'
  └─► sendViaSendGrid()                  ← SendGrid HTTP API (SENDGRID_API_KEY)
        status stays 'sending'
        delivery confirmed via POST /api/sendgrid-notifications webhook

transport = 'smtp'
  └─► sendMail({ smtpConfigId: row.smtp_config_id })
        ├─ smtp_config_id IS NULL → systemConfigFromEnv()   (env vars, no DB)
        └─ smtp_config_id = N    → mailer.smtp_configs WHERE legacy_id = N
```

### Tenant-specific SMTP (DB path)

When an agent is configured with a custom SMTP account (their own Gmail, Outlook, etc.), the outbox row carries that config's `legacy_id` as `smtp_config_id`. `resolveConfig(N)` queries `mailer.smtp_configs WHERE legacy_id = N`.

**There is no silent fallback to the system config.** A missing tenant config throws and retries with backoff — the agent must fix their SMTP settings in the CRM rather than unexpectedly sending from the platform account.

---

## Per-Environment Configuration

All system SMTP config lives in `SMTP_*` env vars. Switching between environments is a pure env file change — no code changes, no DB migrations.

### Local development

```env
SMTP_HOST=172.18.9.19
SMTP_PORT=1025
SMTP_SECURE=false
# No SMTP_USER / SMTP_PASS — mailcatcher requires no auth
SMTP_FROM_EMAIL=noreply@velocitycrm.test
SMTP_FROM_NAME=Velocity CRM
```

All outgoing mail is caught by the shared MailCatcher instance. Nothing is delivered externally.

**MailCatcher endpoints:**
- SMTP (what the Mailer connects to): `172.18.9.19:1025`
- Web UI (view caught emails in browser): `http://mailcatcher.gabriels.net` (nginx proxies :80 → :1080 on 172.18.9.19)

> Port 1025 is the SMTP protocol port — used only by the Mailer, never in a browser.
> Port 80 / 1080 is the HTTP web UI — what you browse to inspect caught emails.
> These are two separate protocols; the web UI nginx proxy has no bearing on the SMTP port.

### Staging

Same MailCatcher instance — identical SMTP env vars. All staging auth emails land in MailCatcher, safe to trigger without worrying about reaching real users.

Server env file: `/etc/velocity-mailer.env`

```env
SMTP_HOST=172.18.9.19
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_FROM_EMAIL=crm@suite.gabriels.ai
SMTP_FROM_NAME=Velocity CRM
```

### Production

```env
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=apikey
SMTP_PASS=SG.<api-key>
SMTP_FROM_EMAIL=crm@suite.gabriels.ai
SMTP_FROM_NAME=Velocity CRM
```

SendGrid SMTP relay with STARTTLS. `SMTP_USER` is always the literal string `apikey`; `SMTP_PASS` is the SendGrid API key.

**Production prerequisite:** `suite.gabriels.ai` must be authenticated in SendGrid (DKIM + SPF DNS records) before emails pass recipient DMARC checks. Domain authentication is currently pending.

---

## SendGrid: Two Distinct Integrations

The Mailer uses SendGrid in two separate ways — do not confuse them:

| | SendGrid SMTP relay | SendGrid HTTP API |
|---|---|---|
| **Env vars** | `SMTP_HOST / SMTP_USER / SMTP_PASS` | `SENDGRID_API_KEY` |
| **Used by** | `mail_queue` worker (system / auth mail) | `email_outbox` worker (`transport='sendgrid'`) |
| **Library** | nodemailer | `@sendgrid/mail` |
| **Delivery confirm** | Synchronous (SMTP response) | Async webhook (`/api/sendgrid-notifications`) |
| **Message tracking** | N/A | `sg_message_id` from `X-Message-Id` response header |
| **Best for** | Transactional auth emails | Bulk / campaign outbox sends |

Both integrations use the **same API key** — `SMTP_PASS` and `SENDGRID_API_KEY` are the same value. They are separate code paths for different use cases.

---

## SendGrid Webhook — Message ID Matching

SendGrid appends `.filter0` (or similar suffix) to the `sg_message_id` in webhook events. The stored value in `email_outbox.sg_message_id` has no suffix. The webhook handler strips it before matching:

```ts
const baseId = event.sg_message_id?.split('.')[0] ?? event.sg_message_id;
```

Webhook events handled in `src/routes/notifications.ts`:

| Event | Action |
|---|---|
| `delivered` | `status='sent'`, `sent_at=now()`, insert CRM activity if `contact_id` present |
| `bounce` | `status='bounced'`, `error_message` = bounce reason |
| `dropped` | `status='failed'`, `error_message` = drop reason |

---

## SMTP Transport Cache

`src/lib/smtp.ts` keeps an in-memory cache of nodemailer transports keyed by `legacy_id` (0 = system/env default), with a 5-minute TTL. This avoids opening a new TCP connection per email.

- **Tenant SMTP** (DB path): credential changes take effect within 5 minutes (next cache eviction).
- **System SMTP** (env path): changes require a service restart — env vars are read at startup.

---

## Important Notes

- **Secrets never in the DB.** The system SMTP password lives only in the env file. `mailer.smtp_configs` stores tenant credentials only — not the platform default.
- **`NOTIFICATION_SMTP_CONFIG_ID=0`** routes notification emails through the system env config. A positive value selects a specific `legacy_id` row from `smtp_configs`.
- **`mail_queue` rows from .NET** always have `smtp_config_id = NULL` — guaranteed to use env vars, no DB lookup, no failure mode from a misconfigured `smtp_configs` row.
- **`mailer.follow_up_jobs`** does not exist on staging — the scheduler logs an error every 30 min at startup. Pre-existing issue, not blocking anything. Will be addressed when the follow-up notification feature is scoped.
