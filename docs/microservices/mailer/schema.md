# Mailer — Database Schema

The Mailer uses two PostgreSQL schemas:

- **`mailer`** — service-owned tables (queues, configs, templates, tracking)
- **`public`** — shared CRM tables; Mailer reads and writes `public.email_outbox` and `public.activities`

Migrations live in `Microservices/Mailer/db/migrations/`.

---

## `mailer` schema

### `mailer.smtp_configs`

SMTP server configurations. Row `id=1` is the platform-wide default (SendGrid SMTP, `is_default=true`). Clients can have their own rows.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `legacy_id` | `INTEGER UNIQUE` | Original `IdSMTPConfig` from MS SQL (0 = system default) |
| `org_id` | `TEXT` | Client org identifier (nullable = platform-wide) |
| `name` | `TEXT NOT NULL` | Human label |
| `host` | `TEXT NOT NULL` | SMTP host |
| `port` | `INTEGER DEFAULT 587` | |
| `secure` | `BOOLEAN DEFAULT false` | TLS |
| `user_name` | `TEXT` | Auth username |
| `password` | `TEXT` | Auth password |
| `from_address` | `TEXT NOT NULL` | Default From: address |
| `reply_to` | `TEXT` | |
| `is_default` | `BOOLEAN DEFAULT false` | Platform default config |
| `service_type` | `TEXT` | e.g. `'sendgrid'` |
| `overridden_from` | `TEXT` | Override From: address |
| `configuration_set` | `TEXT` | AWS SES configuration set for dedicated IP |
| `id_account` | `INTEGER` | Legacy account scope |
| `id_account_group` | `INTEGER` | Legacy account group scope |
| `greeting_timeout_ms` | `INTEGER` | Nodemailer greetingTimeout |
| `socket_timeout_ms` | `INTEGER` | Nodemailer socketTimeout |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | |

**Index:** `idx_smtp_configs_legacy_id` on `legacy_id`

---

### `mailer.settings`

Key-value store for service-level configuration.

| Column | Type | Notes |
|--------|------|-------|
| `key` | `TEXT PK` | |
| `value` | `TEXT NOT NULL` | |
| `updated_at` | `TIMESTAMPTZ` | |

Seed rows: `NotificationIdSMTPConfig = '0'`

---

### `mailer.mail_queue`

Final outbox for all email types. Every email — notification, drip, or transactional — passes through here before SMTP delivery.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `UUID PK` | |
| `type` | `TEXT DEFAULT 'transactional'` | |
| `status` | `INTEGER DEFAULT 0` | 0=ready, 1=sent, 2=processing, −1=failed, −100=validation error |
| `to_address` | `TEXT NOT NULL` | |
| `from_address` | `TEXT` | |
| `reply_to` | `TEXT` | |
| `cc_address` | `TEXT` | |
| `bcc_address` | `TEXT` | |
| `subject` | `TEXT` | |
| `body` | `TEXT` | HTML body |
| `body_text` | `TEXT` | Plain-text body |
| `mobile_preview` | `TEXT` | Email preview text |
| `smtp_config_id` | `INTEGER → smtp_configs` | |
| `validation_guid` | `UUID` | Links to email_tracking, campaign_emails |
| `campaign_id` | `INTEGER` | |
| `drip_email_id` | `INTEGER` | |
| `notification_email_id` | `INTEGER` | |
| `id_message` | `TEXT` | SMTP Message-ID returned by provider |
| `error_message` | `TEXT` | |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | |
| `processed_at` | `TIMESTAMPTZ` | |

**Index:** `idx_mail_queue_status` on `status WHERE status = 0`

---

### `mailer.drip_email_queue`

One row per drip campaign send. Processed in two phases: backlog build → per-contact send.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `org_id` | `TEXT` | |
| `id_account` | `INTEGER` | Legacy account |
| `id_account_group` | `INTEGER` | |
| `id_agent` | `INTEGER` | Sending agent |
| `id_website` | `INTEGER` | |
| `id_campaign` | `INTEGER` | Linked campaign |
| `account_name` | `TEXT` | |
| `authentication_token` | `TEXT` | Used for CRM API `/internal/drip-contacts` |
| `subject` | `TEXT NOT NULL` | |
| `body` | `TEXT NOT NULL` | Mustache HTML template |
| `from_address` | `TEXT` | |
| `cc_address` | `TEXT` | |
| `bcc_address` | `TEXT` | |
| `reply_to_address` | `TEXT` | |
| `id_contacts` | `TEXT` | JSON array of contact IDs |
| `id_status_groups` | `TEXT` | Filter: status groups |
| `id_tag_groups` | `TEXT` | Filter: tag groups |
| `id_lead_type_groups` | `TEXT` | Filter: lead types |
| `id_contact_type_groups` | `TEXT` | Filter: contact types |
| `include_children_contacts_only` | `BOOLEAN` | |
| `activity_comments` | `TEXT` | Activity log comment |
| `id_records` | `TEXT` | JSON array of record IDs |
| `scheduled_at` | `TIMESTAMPTZ` | `NULL` = send immediately |
| `status` | `INTEGER DEFAULT 0` | 0=ReadyToProcess, 3=Preparing, 2=Processing, 10=Sending, 1=Sent, −1=Failed |
| `contacts_total` | `INTEGER` | Set during backlog build |
| `id_smtp_config` | `INTEGER` | |
| `public_access_token` | `TEXT` | |
| `campaign_public_access_url` | `TEXT` | |
| `replace_campaign_public_access_url` | `BOOLEAN` | |
| `email_enable_unsubscription` | `BOOLEAN` | |
| `add_unsubscribe_to_parent_only` | `BOOLEAN` | |
| `unsubscribe` / `unsubscribe_text` | `TEXT` | Footer unsubscribe HTML + plain-text |
| `prepend_view_in_browser` | `BOOLEAN` | |
| `view_in_browser_body` / `_text` | `TEXT` | |
| `powered_by` / `_text` | `TEXT` | |
| `track_open` / `_text` | `TEXT` | Open-tracking HTML snippet + plain-text |
| `track_click` | `TEXT` | Click-tracking base URL |
| `footer_code` / `_text` | `TEXT` | |
| `footer_change` | `BOOLEAN` | |
| `activity_type` | `TEXT` | Activity type logged on send |
| `exclude_unengaged_contacts` | `BOOLEAN` | |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | |

**Index:** `idx_drip_email_queue_status` on `(status, scheduled_at)`

---

### `mailer.drip_email_contacts`

Per-contact backlog row built from the drip queue. Processed individually.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `UUID PK` | |
| `drip_email_id` | `INTEGER → drip_email_queue` ON DELETE CASCADE | |
| `contact_data` | `JSONB NOT NULL` | Full contact object from CRM API |
| `status` | `INTEGER DEFAULT 0` | 0=pending, 1=sent |
| `created_at` | `TIMESTAMPTZ` | |

**Index:** `idx_drip_contacts_queue` on `(drip_email_id, status)`

---

### `mailer.notification_email`

One row per system-triggered notification. Template resolved by type + org scope.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `org_id` | `TEXT` | |
| `id_account` | `INTEGER` | |
| `id_account_group` | `INTEGER` | |
| `id_notification_type` | `INTEGER NOT NULL` | See notification types table below |
| `id_lead` | `INTEGER` | |
| `id_user` | `INTEGER` | |
| `id_agent` | `INTEGER` | |
| `agent_email` | `TEXT` | |
| `agent_name` | `TEXT` | |
| `subject` | `TEXT` | Override; template subject used if null |
| `notification_data` | `JSONB` | Extra context fields merged into template vars |
| `status` | `INTEGER DEFAULT 0` | 0=ready, 3=processing, 10=enqueued to mail_queue, 1=sent, −1=failed |
| `error_message` | `TEXT` | |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | |

**Index:** `idx_notification_email_status` on `(status, id_notification_type) WHERE status = 0`

#### Notification types

| `id_notification_type` | Name |
|------------------------|------|
| 1 | SignUp |
| 2 | PasswordReset |
| 3 | Support |
| 4 | NewLead |
| 5 | LeadRoutingConfirmation |
| 6 | MissedLeadRouting |
| 7 | ListingShowingNotification |
| 9 | RequestLoginSupport |
| 10 | RequestContactsDownload |
| 14 | ListingShowingFeedback |
| 15 | RequestForLeadUpdate (follow-up jobs) |
| 16 | LeadReassign |
| 17 | ContactTypeMatchNotification |
| 18 | CrossMarketingNotification |
| 20 | CreatePropertyWebsiteRequest |
| 21 | LoginFromEmail |
| 22 | SylviaReassignment |
| 100 | Handled by app directly — skipped by mailer |

---

### `mailer.notification_templates`

Mustache templates per notification type. Resolved with specificity: `id_account + id_account_group` match first, then `id_account` only, then global (`0, 0`).

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `id_notification_type` | `INTEGER NOT NULL` | |
| `id_account` | `INTEGER DEFAULT 0` | 0 = global |
| `id_account_group` | `INTEGER DEFAULT 0` | |
| `subject` | `TEXT NOT NULL` | Mustache template |
| `body` | `TEXT NOT NULL` | Mustache HTML |
| `default_from` | `TEXT` | |
| `default_cc` | `TEXT` | |
| `default_bcc` | `TEXT` | |
| `id_smtp_config` | `INTEGER` | |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | |

**Unique:** `(id_notification_type, id_account, id_account_group)`  
**Cache:** 5-minute in-memory cache keyed by the unique tuple.

---

### `mailer.sms_queue`

Contact-targeted SMS queue.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `org_id` | `TEXT` | |
| `id_account` | `INTEGER` | |
| `id_account_group` | `INTEGER` | |
| `to_phone_number` | `TEXT NOT NULL` | Raw; normalised to E.164 at send time |
| `body` | `TEXT NOT NULL` | |
| `status` | `INTEGER DEFAULT 0` | 0=ready, 1=sent, 2=processing, −1=failed |
| `error_message` | `TEXT` | |
| `created_at` | `TIMESTAMPTZ` | |
| `processed_at` | `TIMESTAMPTZ` | |

**Index:** `idx_sms_queue_status` on `status WHERE status = 0`

---

### `mailer.sms_notification_queue`

Broadcast SMS (multiple recipients).

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `org_id` | `TEXT` | |
| `id_account` / `id_account_group` | `INTEGER` | |
| `to_phone_numbers` | `TEXT NOT NULL` | JSON array of phone numbers |
| `body` | `TEXT NOT NULL` | |
| `attachments` | `TEXT` | |
| `status` | `INTEGER DEFAULT 0` | 0=ready, 1=sent |
| `created_at` | `TIMESTAMPTZ` | |

---

### `mailer.message_queue`

Routes a notification to an agent via email or SMS depending on their preference.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `org_id` | `TEXT` | |
| `id_account` / `id_account_group` | `INTEGER` | |
| `id_app_user_context` | `INTEGER` | |
| `id_agents` | `TEXT NOT NULL` | JSON array of agent IDs |
| `message_via` | `INTEGER DEFAULT 10` | 10=email, 20=SMS, 30=either |
| `body` | `TEXT NOT NULL` | |
| `authentication_token` | `TEXT` | |
| `status` | `INTEGER DEFAULT 0` | 0=ready, 1=sent, 2=processing, −1=failed |
| `process_count` | `INTEGER` | |
| `created_at` | `TIMESTAMPTZ` | |
| `updated_at` | `TIMESTAMPTZ` | |

---

### `mailer.email_tracking`

Open and click events for drip + campaign emails.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `BIGSERIAL PK` | |
| `validation_guid` | `UUID NOT NULL` | Links to `mail_queue.validation_guid` |
| `action` | `TEXT NOT NULL` | `'open'` or `'click'` |
| `redirect_url` | `TEXT` | Click target URL |
| `listing_id` | `TEXT` | |
| `custom_tracking` | `TEXT` | |
| `ip_address` | `TEXT` | |
| `user_agent` | `TEXT` | |
| `created_at` | `TIMESTAMPTZ` | |

**Index:** `idx_email_tracking_guid` on `validation_guid`

---

### `mailer.email_unsubscribes`

Unsubscribe records. Unique per `(contact_email, id_agent)`.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `UUID PK` | |
| `validation_guid` | `UUID NOT NULL` | |
| `contact_email` | `TEXT` | |
| `id_agent` | `TEXT` | Agent scope (null = company-wide) |
| `unsubscribed_from` | `TEXT` | Timestamp or category |
| `created_at` | `TIMESTAMPTZ` | |

**Index:** `idx_unsubscribes_guid`, `idx_unsubscribes_email_agent` (unique, partial)

---

### `mailer.campaign_emails`

Per-email send record for drip campaigns. Used for activity logging and reporting.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `BIGSERIAL PK` | |
| `id_campaign` | `INTEGER NOT NULL` | |
| `id_contact` | `INTEGER` | |
| `id_agent` | `INTEGER` | |
| `id_drip_email` | `INTEGER` | |
| `id_account_group` / `id_account` / `id_website` | `INTEGER` | |
| `to_address` | `TEXT` | |
| `from_address` | `TEXT` | |
| `subject` | `TEXT` | |
| `validation_guid` | `UUID` | |
| `id_message` | `TEXT` | SMTP Message-ID |
| `validation_status` | `INTEGER DEFAULT 0` | |
| `activity_type` | `TEXT` | |
| `id_records` | `TEXT` | |
| `contact_name` / `contact_email` / `contact_phone` | `TEXT` | |
| `comments` | `TEXT` | |
| `created_at` | `TIMESTAMPTZ` | |

**Indexes:** `idx_campaign_emails_campaign` on `id_campaign`, `idx_campaign_emails_guid` on `validation_guid`

---

### `mailer.ses_events`

Raw AWS SES bounce/complaint/delivery event log.

| Column | Type |
|--------|------|
| `id` | `BIGSERIAL PK` |
| `event_type` | `TEXT NOT NULL` |
| `message_id` | `TEXT` |
| `recipients` | `JSONB` |
| `raw_payload` | `JSONB` |
| `created_at` | `TIMESTAMPTZ` |

---

### `mailer.sendgrid_events`

Raw SendGrid event log (all event types).

| Column | Type |
|--------|------|
| `id` | `BIGSERIAL PK` |
| `event_type` | `TEXT NOT NULL` |
| `email` | `TEXT` |
| `sg_message_id` | `TEXT` |
| `raw_payload` | `JSONB` |
| `created_at` | `TIMESTAMPTZ` |

---

### `mailer.lead_routing`

Verification-code based lead acknowledgment tracking.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `id_lead` | `INTEGER NOT NULL` | |
| `verification_code` | `TEXT UNIQUE` | Random token in routing email link |
| `id_contact` | `INTEGER DEFAULT 0` | |
| `host` | `TEXT DEFAULT 'crm.gabriels.net'` | |
| `seq` | `INTEGER DEFAULT 1` | Routing attempt sequence |
| `status` | `INTEGER DEFAULT 0` | 0=pending, 1=acknowledged |
| `acknowledged_at` | `TIMESTAMPTZ` | |
| `created_at` | `TIMESTAMPTZ` | |

**Indexes:** `idx_lead_routing_code`, `idx_lead_routing_status`

---

### `mailer.staff_routing`

AE project / staff routing acknowledgment.

| Column | Type | Notes |
|--------|------|-------|
| `id` | `SERIAL PK` | |
| `id_task` | `INTEGER NOT NULL` | |
| `verification_code` | `TEXT UNIQUE` | |
| `host` | `TEXT` | |
| `status` | `INTEGER DEFAULT 0` | |
| `result_data` | `JSONB` | |
| `acknowledged_at` | `TIMESTAMPTZ` | |
| `created_at` | `TIMESTAMPTZ` | |

---

### `mailer.task_reviews`

Post-task review forms.

| Column | Type |
|--------|------|
| `id` | `SERIAL PK` |
| `id_task` | `INTEGER NOT NULL` |
| `review_by` | `INTEGER` |
| `rating` | `INTEGER` |
| `comments` | `TEXT` |
| `verification_code` | `TEXT UNIQUE` |
| `created_at` | `TIMESTAMPTZ` |

---

### `mailer.testimonial_queue`

Testimonial email job queue.

| Column | Type |
|--------|------|
| `id` | `SERIAL PK` |
| `id_testimonial` | `INTEGER UNIQUE NOT NULL` |
| `template_key` | `TEXT` |
| `status` | `INTEGER DEFAULT 0` |
| `data` | `JSONB` |
| `error_message` | `TEXT` |
| `created_at` | `TIMESTAMPTZ` |
| `processed_at` | `TIMESTAMPTZ` |

---

## `public` schema (Mailer-relevant tables)

### `public.email_outbox`

Agent-composed emails. Owned by the .NET API; processed exclusively by the Mailer.  
Migration: `crm/db/migrations/0026_email_outbox.sql`

| Column | Type | Notes |
|--------|------|-------|
| `id` | `UUID PK DEFAULT gen_random_uuid()` | |
| `org_id` | `UUID NOT NULL → organizations(id)` | |
| `agent_id` | `UUID NOT NULL → app_user(id)` | |
| `contact_id` | `UUID → contacts(id) ON DELETE SET NULL` | Nullable |
| `to_address` | `TEXT NOT NULL` | |
| `from_address` | `TEXT NOT NULL DEFAULT 'crm@suite.gabriels.ai'` | Never from request; hardcoded in .NET repo |
| `reply_to` | `TEXT` | Agent's email, resolved at enqueue time |
| `subject` | `TEXT NOT NULL` | |
| `body_html` | `TEXT NOT NULL` | |
| `body_text` | `TEXT` | Plain-text fallback |
| `transport` | `TEXT NOT NULL DEFAULT 'smtp'` | `'sendgrid'` or `'smtp'` |
| `smtp_config_id` | `INTEGER` | `NULL` → use `is_default=true` row |
| `status` | `TEXT NOT NULL DEFAULT 'queued'` | See status flow below |
| `sg_message_id` | `TEXT UNIQUE` | SendGrid `x-message-id` header; suffix stripped |
| `retry_count` | `INTEGER DEFAULT 0` | |
| `next_retry_at` | `TIMESTAMPTZ` | Null until first failure |
| `sent_at` | `TIMESTAMPTZ` | |
| `error_message` | `TEXT` | Last error |
| `activity_logged` | `BOOLEAN DEFAULT false` | Prevents duplicate activity inserts on webhook replay |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Trigger-maintained |

**Constraints:**
```sql
CONSTRAINT chk_email_outbox_status    CHECK (status    IN ('queued','sending','sent','bounced','failed','cancelled'))
CONSTRAINT chk_email_outbox_transport CHECK (transport IN ('sendgrid','smtp'))
```

**Indexes:**

| Index | Columns | Condition |
|-------|---------|-----------|
| `idx_email_outbox_org_agent` | `(org_id, agent_id)` | — |
| `idx_email_outbox_contact` | `contact_id` | `WHERE contact_id IS NOT NULL` |
| `idx_email_outbox_worker` | `(status, next_retry_at)` | `WHERE status IN ('queued','sending')` |
| `uq_email_outbox_sg_message` | `sg_message_id` UNIQUE | `WHERE sg_message_id IS NOT NULL` |

**Status flow:**
```
queued → sending → sent       (SendGrid: via delivered webhook)
                             (SMTP: immediate on success)
queued → sending → queued    (retry backoff, retry_count++)
queued → sending → failed    (retry_count = 5)
queued → sending → bounced   (SendGrid bounce webhook)
queued → cancelled           (.NET DELETE /api/email/outbox/:id, only from 'queued')
```
