# Velocity Mailer — Service Overview

The Velocity Mailer is a Node.js 20 / TypeScript microservice that owns all outbound message delivery for the platform: transactional emails, drip campaigns, agent-sent emails, SMS, and in-app notifications. It runs alongside the .NET API and Fastify CRM API but is independently deployed.

## Responsibilities

| Concern | Description |
|---------|-------------|
| **Transactional email** | System-generated notifications (lead assigned, password reset, etc.) via `mailer.notification_email` |
| **Drip campaigns** | Per-contact template rendering + SMTP delivery from `mailer.drip_email_queue` |
| **Agent-sent email** | One-off emails composed by an agent, queued in `public.email_outbox`, sent via SendGrid or SMTP |
| **SMS** | Contact and broadcast SMS via Twilio from `mailer.sms_queue` / `sms_notification_queue` |
| **Message dispatcher** | Sends email or SMS to agents based on notification preferences (`mailer.message_queue`) |
| **Webhooks** | Receives SendGrid delivery/bounce events; updates outbox status and logs CRM activities |
| **Tracking** | Open pixel, click redirect, unsubscribe, and marketing automation endpoints |
| **Lead routing** | Verification-code email forms for agent lead acknowledgment and compliance |
| **Task reviews** | Verification-code forms for post-task rating and comments |

## Runtime

| Property | Value |
|----------|-------|
| **Port** | `3002` (staging + production) |
| **Process manager** | systemd (`velocity-mailer.service`) |
| **Source** | `Microservices/Mailer/` inside the monorepo |
| **Entry point** | `dist/server.ts` (compiled to `dist/server.js`) |
| **Database** | PostgreSQL — `mailer` schema (own tables) + `public` schema (reads `email_outbox`, `contacts`, `app_user`, `activities`) |
| **Node** | 20 LTS |

## Quick start (local)

```bash
cd Microservices/Mailer
cp .env.example .env        # fill in DATABASE_URL, SENDGRID_API_KEY, TWILIO_*
npm install
npm run migrate             # apply DB migrations to mailer schema
npm run dev                 # ts-node server (hot reload)
```

## Build and deploy

The deploy script at `~/velocity-scripts/deploy.sh` handles this automatically when `Microservices/Mailer/**` files change:

```bash
npm run build               # tsc → dist/
npm run migrate             # runs mailer DB migrations
sudo systemctl restart velocity-mailer
```

To run the worker process separately from the HTTP server (not currently used in production):

```bash
WORKER_TYPE=all node dist/worker.js   # 'mail' | 'sms' | 'notification' | 'drip' | 'all'
```

## Health check

```bash
curl http://localhost:3002/health
# {"status":"ok","service":"velocity-mailer","env":"production"}
```

## Key files

| Path | Purpose |
|------|---------|
| `src/server.ts` | Express server + all route mounts + worker initialisation |
| `src/scheduler.ts` | In-process `setInterval` job runner |
| `src/worker.ts` | Standalone worker-only entry point (no HTTP) |
| `src/config.ts` | Typed env-var config (single source of truth) |
| `src/db.ts` | `pg.Pool` + typed `query()` helper |
| `src/lib/sendgrid.ts` | SendGrid API wrapper |
| `src/lib/smtp.ts` | Nodemailer transport + legacy SMTP config cache |
| `src/lib/sms.ts` | Twilio SMS sender + URL shortener |
| `src/lib/template.ts` | Mustache render + HTML-to-text + click-tracking injection |
| `src/queues/emailOutboxQueue.ts` | Agent-sent email outbox worker |
| `src/queues/mailQueue.ts` | Legacy transactional mail sender |
| `src/queues/notificationQueue.ts` | Notification template builder → mail queue |
| `src/queues/dripEmailQueue.ts` | Drip campaign processor (2-phase) |
| `src/queues/smsQueue.ts` | SMS delivery worker |
| `src/queues/messageQueue.ts` | Agent message dispatcher |
| `src/routes/notifications.ts` | SendGrid + SES webhook handler |
| `db/migrations/` | PostgreSQL migration files for the `mailer` schema |

## Related docs

- [Architecture & Data Flows](architecture.md)
- [Database Schema](schema.md)
- [HTTP Routes](routes.md)
- [Queue Workers & Jobs](queues.md)
- [Configuration Reference](config.md)
- [Email Send & Outbox design decisions](../../EMAIL_SEND_OUTBOX.md)
