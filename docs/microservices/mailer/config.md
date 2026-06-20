# Mailer — Configuration Reference

All configuration is in `src/config.ts`. Values come from environment variables; defaults are shown below.

Production env file: `/home/jeyam/velocity-crm-src/Microservices/Mailer/.env`

---

## Server

| Variable | Default | Required | Notes |
|----------|---------|----------|-------|
| `PORT` | `3001` | no | Production overrides to `3002` |
| `NODE_ENV` | — | no | `'development'` or `'production'` |
| `LOG_LEVEL` | `'info'` | no | Pino log level |

---

## Database

| Variable | Default | Required | Notes |
|----------|---------|----------|-------|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/velocity` | **yes** | PostgreSQL connection string |
| `DB_POOL_MAX` | `10` | no | `pg.Pool` max connections |

---

## System SMTP

Source of truth for all platform-level mail (auth emails, outbox default). Env vars replace the DB `is_default` row — no secrets in the database. See [email-transport.md](email-transport.md) for full per-environment switching guide.

| Variable | Default | Notes |
|----------|---------|-------|
| `SMTP_HOST` | `localhost` | SMTP server hostname or IP |
| `SMTP_PORT` | `1025` | SMTP port (1025 = mailcatcher dev, 587 = SendGrid staging/prod) |
| `SMTP_SECURE` | `false` | `true` = TLS from the start; `false` = STARTTLS or plain |
| `SMTP_USER` | _(blank)_ | SMTP username — blank for mailcatcher, `apikey` for SendGrid relay |
| `SMTP_PASS` | _(blank)_ | SMTP password — blank for mailcatcher, SendGrid API key for relay |
| `SMTP_FROM_EMAIL` | `noreply@velocitycrm.test` | Default From: address |
| `SMTP_FROM_NAME` | `Velocity CRM` | Default From: display name |

---

## SendGrid HTTP API

Used for `email_outbox` rows where `transport='sendgrid'` (bulk/campaign sends via the HTTP API, not SMTP relay). Distinct from the SMTP vars above.

| Variable | Default | Required | Notes |
|----------|---------|----------|-------|
| `SENDGRID_API_KEY` | — | **yes (for SendGrid transport)** | Same API key value as `SMTP_PASS` on prod |
| `SENDGRID_FROM_EMAIL` | `'crm@suite.gabriels.ai'` | no | From: address for SendGrid API sends |
| `SENDGRID_FROM_NAME` | `'Velocity CRM'` | no | From: display name |

---

## Twilio

| Variable | Default | Required | Notes |
|----------|---------|----------|-------|
| `TWILIO_ACCOUNT_SID` | — | **yes (for SMS)** | |
| `TWILIO_AUTH_TOKEN` | — | **yes (for SMS)** | |
| `TWILIO_FROM_NUMBER` | — | **yes (for SMS)** | E.164 format |

---

## Email outbox worker

| Variable | Default | Notes |
|----------|---------|-------|
| `EMAIL_OUTBOX_POLL_MS` | `5000` | How often to check `public.email_outbox` for queued rows |
| `EMAIL_OUTBOX_BATCH` | `10` | Max rows claimed per poll cycle |

---

## Mail queue worker

| Variable | Default | Notes |
|----------|---------|-------|
| `MAIL_QUEUE_POLL_MS` | `5000` | Poll interval for `mailer.mail_queue` |
| `MAX_EMAILS_PER_BATCH` | `10` | Max concurrent SMTP sends per cycle |
| `NOTIFICATION_SMTP_CONFIG_ID` | `0` | `legacy_id` of smtp_configs row for notification emails; `0` = system env config |

---

## SMS queue worker

| Variable | Default | Notes |
|----------|---------|-------|
| `SMS_QUEUE_POLL_MS` | `10000` | Poll interval for `mailer.sms_queue` |
| `MAX_SMS_PER_BATCH` | `20` | Max SMS per cycle (effective cap is 5 due to Twilio rate limit) |

---

## Notification queue worker

| Variable | Default | Notes |
|----------|---------|-------|
| `NOTIFICATION_QUEUE_POLL_MS` | `5000` | Poll interval for `mailer.notification_email` |

---

## Drip email worker

| Variable | Default | Notes |
|----------|---------|-------|
| `DRIP_QUEUE_POLL_MS` | `10000` | Poll interval for `mailer.drip_email_queue` |

---

## CRM API integration

| Variable | Default | Notes |
|----------|---------|-------|
| `CRM_API_URL` | `http://localhost:3000` | Base URL for Fastify CRM API |
| `CRM_INTERNAL_TOKEN` | — | Bearer token for `/internal/*` CRM routes (drip contacts, follow-up agents) |

---

## Development

| Variable | Default | Notes |
|----------|---------|-------|
| `REDIRECT_EMAIL_ADDRESS` | `'dev@gabriels.net'` | In dev mode, all outbound emails redirect to this address instead of the real recipient |

---

## Misc

| Variable | Notes |
|----------|-------|
| `URL_SHORTENER_ENDPOINT` | REST endpoint for shortening tracking URLs in drip emails |

---

## Staging server env file

Location: `/etc/velocity-mailer.env` on `172.18.56.46`.

Staging points at the shared MailCatcher instance so no email reaches real users during development. See [email-transport.md](email-transport.md) for the full environment switching guide.

---

## Worker modes (`WORKER_TYPE`)

When running `dist/worker.js` instead of `dist/server.js`, set this to limit which queues are active:

| Value | Active queues |
|-------|--------------|
| `'mail'` | mail queue sender only |
| `'sms'` | SMS queue sender only |
| `'notification'` | notification builder → mail queue |
| `'drip'` | drip campaign processor |
| `'all'` (default) | all queues + all scheduled jobs |
