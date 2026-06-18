# Mailer — HTTP Routes

Base URL (staging): `http://localhost:3002` (not exposed directly; nginx routes to it for webhook paths).

All routes use Express. No JWT auth on the mailer — it sits behind nginx and is not publicly addressable except for specific webhook and verification-code paths.

---

## Health

### `GET /health`

```json
{ "status": "ok", "service": "velocity-mailer", "env": "production" }
```

---

## Email send

### `POST /send-email`

Enqueue a transactional email directly into `mailer.mail_queue`.

**Request body:**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `to` | `string` | yes | Recipient email |
| `subject` | `string` | yes | |
| `body` | `string` | yes | HTML |
| `from` | `string` | no | Falls back to SMTP config `from_address` |
| `replyTo` | `string` | no | |
| `cc` | `string` | no | |
| `bcc` | `string` | no | |
| `smtpConfigId` | `number` | no | `null` = use default |
| `validationGuid` | `string` | no | UUID for tracking |
| `campaignId` | `number` | no | |

**Response:** `200 { message: 'Email queued' }`

> Note: agent-initiated one-off emails use `POST /api/email/send` on the .NET API, not this endpoint. This endpoint is for internal service-to-service calls.

---

### `POST /send-sms`

Enqueue an SMS into `mailer.sms_queue`.

**Request body:**

| Field | Type | Required |
|-------|------|----------|
| `to` | `string` | yes |
| `body` | `string` | yes |

**Response:** `200 { message: 'SMS queued' }`

---

## SMS webhooks

### `POST /sms/incoming`

Inbound SMS webhook from Twilio (generic).

### `POST /sms/incoming/lead-reply`

Inbound SMS reply from a lead. Body: `{ idAccount, idAccountGroup, ... }`.

### `POST /sms/incoming/acknowledge-lead-routing`

Agent replies to a routing SMS with a verification code to acknowledge lead receipt.

---

## Provider webhooks

### `POST /ses-notifications`

AWS SES event webhook (bounce, complaint, delivery). Logs to `mailer.ses_events`.

### `POST /sendgrid-notifications`

SendGrid Event Webhook. Handles:

| Event | Action |
|-------|--------|
| `delivered` | If `sg_message_id` matches a row in `public.email_outbox`: set `status='sent'`, `sent_at=now()`, INSERT activity, `activity_logged=true`. Also logs to `mailer.sendgrid_events`. |
| `bounce` | If matches `email_outbox`: set `status='bounced'`. Also checks `mailer.campaign_emails`. |
| `dropped` | If matches `email_outbox`: set `status='failed'`. |
| `spamreport` | Logs to `mailer.sendgrid_events`. |
| `unsubscribe` | Logs to `mailer.sendgrid_events`. |

`sg_message_id` matching: SendGrid fires `<uuid>.<filter>` — strip the suffix with `.split('.')[0]` before comparing to the stored UUID.

---

## Lead routing

### `GET /lead-routing/acknowledge/:verificationCode`

Agent clicks the link in a lead routing email. Sets `mailer.lead_routing.status=1`, `acknowledged_at=now()`. Returns an HTML confirmation page.

### `GET /lead-routing/template/:verificationCode`

Returns the lead routing email template for the given verification code (used to preview the routing email).

### `GET /staff-routing/acknowledge/:verificationCode`

AE acknowledges a project/staff routing request.

---

## Email tracking

### `GET /track/:validationGuid/open.gif`

Returns a 1×1 transparent GIF. Inserts `mailer.email_tracking` row `action='open'`.

### `GET /track/:validationGuid/click/:url`

`url` is a base64url-encoded redirect target. Inserts `action='click'`, then 302 redirects to the decoded URL.

### `GET /track/:validationGuid/mk-automation`

Marketing automation open-tracking endpoint. Inserts `action='open'`.

---

## Unsubscribe

### `GET /unsubscribe/:verificationCode`

Renders an HTML unsubscribe form (Mustache template). Shows either company-level or agent-scoped unsubscribe options depending on the `drip_email_queue` row.

### `POST /unsubscribe/:verificationCode`

Processes the unsubscribe. Inserts into `mailer.email_unsubscribes` (unique on `contact_email + id_agent`). Returns a confirmation page.

---

## Task review

### `GET /task-review/:verificationCode`

Returns the task review form for the given code.

### `POST /task-review/:verificationCode`

Submits the review. Writes `rating` and `comments` to `mailer.task_reviews`. Expires the verification code after submission (one-time use).

---

## Internal / scheduled (not HTTP)

These are functions called on a schedule by `src/scheduler.ts`, not HTTP routes. They share the same worker process as the HTTP server.

| Job | Function | Schedule |
|-----|----------|----------|
| `ProcessMailQueue` | `drainMailQueue` | 5s |
| `ProcessSMSQueue` | `drainSmsQueue` | 10s |
| `ProcessSMSNotificationQueue` | `processSmsNotificationQueue` | 15s |
| `ProcessNotifQueue` | `drainNotificationQueue` | 5s |
| `ProcessDripQueue` | `drainDripQueue` | 10s |
| `ProcessMessageQueue` | `processMessageQueue` | 15s |
| `ProcessEmailOutbox` | `drainEmailOutboxQueue` | 5s |
| `ProcessLeadRouting` | `processLeadRouting` | 30s |
| `ProcessAEProjectRouting` | `processAEProjectRouting` | 60s |
| `ProcessLeadCompliance` | `processLeadCompliance` | 5 min |
| `ProcessTestimonials` | `processTestimonials` | 60s |
| `ProcessFollowUpNotifications` | `processFollowUpNotifications` | 30 min |
