/**
 * Email Outbox Queue Processor
 *
 * Polls public.email_outbox for queued agent-sent emails and delivers them
 * via SendGrid (REST API) or SMTP (nodemailer), according to the transport field.
 *
 * Status flow:
 *   queued → sending → sent      (SendGrid: on 'delivered' webhook)
 *   queued → sending → sent      (SMTP: on successful SMTP response)
 *   queued → queued  (retry)     (transient error — exponential backoff, max 5 attempts)
 *   queued → failed              (retry_count = 5)
 *   sending → bounced            (SendGrid webhook 'bounce')
 *
 * Activity is logged on 'sent' transition only (not at enqueue time).
 * For SMTP sends the activity is written here. For SendGrid the webhook handler writes it.
 */
import { pool } from '../db.js';
import { sendMail } from '../lib/smtp.js';
import { sendViaSendGrid } from '../lib/sendgrid.js';
import { childLogger } from '../logger.js';
import { config } from '../config.js';

const log = childLogger('emailOutboxQueue');

interface OutboxRow {
  id:             string;
  org_id:         string;
  agent_id:       string;
  contact_id:     string | null;
  to_address:     string;
  from_address:   string;
  reply_to:       string | null;
  subject:        string;
  body_html:      string;
  body_text:      string | null;
  transport:      string;
  smtp_config_id: number | null;
  retry_count:    number;
}

/** Exponential backoff: 30s, 1m, 2m, 4m, 8m */
function backoffSeconds(retryCount: number): number {
  return 30 * Math.pow(2, retryCount - 1);
}

async function claimAndSendOne(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query<OutboxRow>(`
      SELECT id, org_id, agent_id, contact_id,
             to_address, from_address, reply_to,
             subject, body_html, body_text,
             transport, smtp_config_id, retry_count
      FROM public.email_outbox
      WHERE status = 'queued'
        AND (next_retry_at IS NULL OR next_retry_at <= now())
      ORDER BY created_at
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    `);

    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return false;
    }

    const row = rows[0]!;

    await client.query(
      `UPDATE public.email_outbox SET status = 'sending', updated_at = now() WHERE id = $1`,
      [row.id]
    );
    await client.query('COMMIT');

    if (row.transport === 'sendgrid') {
      await handleSendGrid(row);
    } else {
      await handleSmtp(row);
    }

    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    log.error({ err }, 'claimAndSendOne error');
    return false;
  } finally {
    client.release();
  }
}

async function handleSendGrid(row: OutboxRow): Promise<void> {
  const { sgMessageId, error } = await sendViaSendGrid({
    to:      row.to_address,
    replyTo: row.reply_to ?? undefined,
    subject: row.subject,
    html:    row.body_html,
    text:    row.body_text ?? undefined,
  });

  if (error || !sgMessageId) {
    await applyRetryOrFail(row, error?.message ?? 'SendGrid send failed — no message ID returned');
    return;
  }

  // Status stays 'sending' — moves to 'sent' on 'delivered' webhook
  await pool.query(
    `UPDATE public.email_outbox
     SET sg_message_id = $1, updated_at = now()
     WHERE id = $2`,
    [sgMessageId, row.id]
  );
  log.info({ id: row.id, sgMessageId }, 'SendGrid: email accepted, awaiting delivery webhook');
}

async function handleSmtp(row: OutboxRow): Promise<void> {
  const { messageId, error } = await sendMail({
    to:           row.to_address,
    from:         row.from_address,
    replyTo:      row.reply_to ?? undefined,
    subject:      row.subject,
    html:         row.body_html,
    text:         row.body_text ?? '',
    smtpConfigId: row.smtp_config_id ?? undefined,
  });

  if (error) {
    await applyRetryOrFail(row, error.message);
    return;
  }

  // SMTP has no delivery webhook — mark sent immediately and log activity
  await pool.query(
    `UPDATE public.email_outbox
     SET status = 'sent', sg_message_id = $1, sent_at = now(), activity_logged = true, updated_at = now()
     WHERE id = $2`,
    [messageId, row.id]
  );

  await logActivity(row);
  log.info({ id: row.id, messageId }, 'SMTP: email sent');
}

async function applyRetryOrFail(row: OutboxRow, errorMessage: string): Promise<void> {
  const newRetryCount = row.retry_count + 1;
  const MAX_RETRIES = 5;

  if (newRetryCount >= MAX_RETRIES) {
    await pool.query(
      `UPDATE public.email_outbox
       SET status = 'failed', retry_count = $1, error_message = $2, updated_at = now()
       WHERE id = $3`,
      [newRetryCount, errorMessage, row.id]
    );
    log.warn({ id: row.id, retryCount: newRetryCount, errorMessage }, 'Email outbox: max retries reached, marked failed');
    return;
  }

  const backoffMs = backoffSeconds(newRetryCount) * 1000;
  await pool.query(
    `UPDATE public.email_outbox
     SET status = 'queued', retry_count = $1, next_retry_at = now() + ($2 || ' milliseconds')::interval,
         error_message = $3, updated_at = now()
     WHERE id = $4`,
    [newRetryCount, backoffMs, errorMessage, row.id]
  );
  log.warn({ id: row.id, retryCount: newRetryCount, backoffMs, errorMessage }, 'Email outbox: retry scheduled');
}

async function logActivity(row: OutboxRow): Promise<void> {
  try {
    await pool.query(`
      INSERT INTO public.activities
        (id, org_id, agent_id, contact_id, type, status, d, dt, subject, direction, source)
      VALUES
        (gen_random_uuid(), $1, $2, $3, 'Email', 'completed', now()::date, now(), $4, 'outbound', 'crm')
    `, [row.org_id, row.agent_id, row.contact_id, row.subject]);
  } catch (err) {
    log.error({ err, outboxId: row.id }, 'Failed to log email activity');
  }
}

export async function drainEmailOutboxQueue(): Promise<void> {
  const processed = await claimAndSendOne();
  if (processed) {
    await drainEmailOutboxQueue();
  }
}

export function startEmailOutboxWorker(): void {
  const pollMs = config.emailOutbox.pollMs;

  async function poll() {
    try {
      await drainEmailOutboxQueue();
    } catch (err) {
      log.error({ err }, 'Email outbox worker error');
    }
    setTimeout(poll, pollMs);
  }

  log.info({ pollMs }, 'Email outbox worker started');
  poll();
}
