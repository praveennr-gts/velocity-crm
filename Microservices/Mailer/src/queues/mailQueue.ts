/**
 * Mail Queue Processor
 *
 * Replaces Redis mailqueue (zset) + emailQueueWorker.js.
 * Uses SELECT FOR UPDATE SKIP LOCKED so multiple workers can run safely.
 *
 * ProcessStatus codes:
 *   0  = ready
 *   2  = processing
 *   1  = sent
 *  -1  = failed
 *  -100 = validation/SMTP error
 */
import pLimit from 'p-limit';
import { pool } from '../db.js';
import { sendMail } from '../lib/smtp.js';
import { childLogger } from '../logger.js';
import { config } from '../config.js';

const log = childLogger('mailQueue');

interface MailQueueRow {
  id: string;
  type: string;
  to_address: string;
  from_address: string | null;
  reply_to: string | null;
  cc_address: string | null;
  bcc_address: string | null;
  subject: string | null;
  body: string | null;
  body_text: string | null;
  mobile_preview: string | null;
  smtp_config_id: number | null;
  validation_guid: string | null;
  campaign_id: number | null;
  drip_email_id: number | null;
  notification_email_id: number | null;
}

async function claimAndSendOne(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query<MailQueueRow>(
      `SELECT id, type, to_address, from_address, reply_to, cc_address, bcc_address,
              subject, body, body_text, smtp_config_id, validation_guid,
              campaign_id, drip_email_id, notification_email_id
       FROM mailer.mail_queue
       WHERE status = 0
       ORDER BY created_at
       LIMIT 1
       FOR UPDATE SKIP LOCKED`
    );

    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return false;
    }

    const email = rows[0]!;

    await client.query(
      `UPDATE mailer.mail_queue SET status = 2, updated_at = NOW() WHERE id = $1`,
      [email.id]
    );

    await client.query('COMMIT');

    const { messageId, error } = await sendMail({
      to:          email.to_address,
      from:        email.from_address ?? undefined,
      replyTo:     email.reply_to ?? undefined,
      cc:          email.cc_address ?? undefined,
      bcc:         email.bcc_address ?? undefined,
      subject:     email.subject ?? '',
      html:        email.body ?? '',
      text:        email.body_text ?? '',
      smtpConfigId: email.smtp_config_id ?? undefined,
    });

    const newStatus = error ? -1 : 1;
    const errorMsg  = error ? error.message : null;

    await pool.query(
      `UPDATE mailer.mail_queue
       SET status = $1, id_message = $2, error_message = $3, processed_at = NOW(), updated_at = NOW()
       WHERE id = $4`,
      [newStatus, messageId, errorMsg, email.id]
    );

    if (!error) {
      await postSendHook(email, messageId);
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

/**
 * After a successful send, update campaign/drip/notification tracking tables.
 */
async function postSendHook(email: MailQueueRow, messageId: string | null): Promise<void> {
  try {
    if (email.campaign_id && email.drip_email_id) {
      await pool.query(
        `UPDATE mailer.campaign_emails
         SET id_message = $1, validation_status = NULL
         WHERE validation_guid = $2`,
        [messageId, email.validation_guid]
      );

      await decreaseDripCounter(email.drip_email_id);
    }

    if (email.notification_email_id) {
      await pool.query(
        `UPDATE mailer.notification_email
         SET status = 1, updated_at = NOW()
         WHERE id = $1`,
        [email.notification_email_id]
      );
    }
  } catch (err) {
    log.error({ err, emailId: email.id }, 'postSendHook error');
  }
}

async function decreaseDripCounter(dripEmailId: number): Promise<void> {
  const { rows } = await pool.query<{ contacts_total: number }>(
    `UPDATE mailer.drip_email_queue
     SET contacts_total = GREATEST(contacts_total - 1, 0), updated_at = NOW()
     WHERE id = $1
     RETURNING contacts_total`,
    [dripEmailId]
  );

  const remaining = rows[0]?.contacts_total ?? 1;
  if (remaining === 0) {
    await pool.query(
      `UPDATE mailer.drip_email_queue SET status = 1, updated_at = NOW() WHERE id = $1 AND status = 10`,
      [dripEmailId]
    );
    log.info({ dripEmailId }, 'Drip campaign fully sent');
  }
}

/**
 * Process a batch of emails with concurrency control.
 * Returns number of emails processed.
 */
export async function processMailQueueBatch(maxConcurrent = 10): Promise<number> {
  const limit = pLimit(maxConcurrent);
  const tasks = Array.from({ length: maxConcurrent }, () => limit(claimAndSendOne));
  const results = await Promise.allSettled(tasks);
  return results.filter((r) => r.status === 'fulfilled' && r.value === true).length;
}

/**
 * Drains the mail queue recursively until empty.
 */
export async function drainMailQueue(): Promise<void> {
  const processed = await processMailQueueBatch(config.worker.maxEmailsPerBatch);
  if (processed > 0) {
    await drainMailQueue();
  }
}

/**
 * Starts the mail queue polling loop.
 */
export function startMailQueueWorker(): void {
  const pollMs = config.worker.mailQueuePollMs;

  async function poll() {
    try {
      await drainMailQueue();
    } catch (err) {
      log.error({ err }, 'Mail queue worker error');
    }
    setTimeout(poll, pollMs);
  }

  log.info({ pollMs }, 'Mail queue worker started');
  poll();
}

/**
 * Enqueues an email directly into the mail queue table.
 */
export async function enqueueEmail(opts: {
  type?: string;
  to: string;
  from?: string;
  replyTo?: string;
  cc?: string;
  bcc?: string;
  subject: string;
  body: string;
  bodyText: string;
  mobilePreview?: string;
  smtpConfigId?: number;
  validationGuid?: string;
  campaignId?: number;
  dripEmailId?: number;
  notificationEmailId?: number;
}): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO mailer.mail_queue
       (type, to_address, from_address, reply_to, cc_address, bcc_address,
        subject, body, body_text, mobile_preview, smtp_config_id, validation_guid,
        campaign_id, drip_email_id, notification_email_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::uuid,$13,$14,$15)
     RETURNING id`,
    [
      opts.type ?? 'transactional',
      opts.to,
      opts.from ?? null,
      opts.replyTo ?? null,
      opts.cc ?? null,
      opts.bcc ?? null,
      opts.subject,
      opts.body,
      opts.bodyText,
      opts.mobilePreview ?? null,
      opts.smtpConfigId ?? null,
      opts.validationGuid ?? null,
      opts.campaignId ?? null,
      opts.dripEmailId ?? null,
      opts.notificationEmailId ?? null,
    ]
  );
  return rows[0]!.id;
}
