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

## SendGrid

| Variable | Default | Required | Notes |
|----------|---------|----------|-------|
| `SENDGRID_API_KEY` | — | **yes (for SendGrid transport)** | Platform SendGrid API key |
| `SENDGRID_FROM_EMAIL` | `'crm@suite.gabriels.ai'` | no | From: address for SendGrid sends |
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
| `NOTIFICATION_SMTP_CONFIG_ID` | `1` | SMTP config row used for notification emails |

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

## Staging `.env` additions (since email outbox feature)

The following were added to the server env file when the email outbox feature was deployed:

```
SENDGRID_API_KEY=SG.xxx
SENDGRID_FROM_EMAIL=crm@suite.gabriels.ai
SENDGRID_FROM_NAME=Velocity CRM
```

The platform SMTP config (id=1 in `mailer.smtp_configs`) was also inserted pointing at `smtp.sendgrid.net:587` with the same API key as the SMTP password.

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
