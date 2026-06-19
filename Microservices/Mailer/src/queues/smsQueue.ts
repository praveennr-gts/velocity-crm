/**
 * SMS Queue Processor
 *
 * Replaces processManager.js ProcessSMSQueue + ProcessSMSNotificationQueue.
 * Uses SELECT FOR UPDATE SKIP LOCKED for safe concurrent workers.
 */
import pLimit from 'p-limit';
import { pool } from '../db.js';
import { sendSms, shortenUrl } from '../lib/sms.js';
import { formatPhoneE164, formatPhoneList } from '../lib/phone.js';
import { childLogger } from '../logger.js';
import { config } from '../config.js';

const log = childLogger('smsQueue');

// ── SMS Contact Queue ─────────────────────────────────────────────────────

interface SmsQueueRow {
  id: number;
  to_phone_number: string;
  body: string;
  id_account: number | null;
  id_account_group: number | null;
}

async function claimAndSendSms(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<SmsQueueRow>(
      `SELECT id, to_phone_number, body, id_account, id_account_group
       FROM mailer.sms_queue
       WHERE status = 0
       ORDER BY created_at
       LIMIT 1
       FOR UPDATE SKIP LOCKED`
    );

    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return false;
    }

    const rec = rows[0]!;
    await client.query(
      `UPDATE mailer.sms_queue SET status = 2, processed_at = NOW() WHERE id = $1`,
      [rec.id]
    );
    await client.query('COMMIT');

    const to = formatPhoneE164(rec.to_phone_number);
    if (!to) {
      log.error({ id: rec.id, phone: rec.to_phone_number }, 'Invalid phone number');
      await pool.query(`UPDATE mailer.sms_queue SET status = -1, error_message = 'Invalid phone number' WHERE id = $1`, [rec.id]);
      return true;
    }

    const { error } = await sendSms(to, rec.body);
    await pool.query(
      `UPDATE mailer.sms_queue SET status = $1, error_message = $2, processed_at = NOW() WHERE id = $3`,
      [error ? -1 : 1, error?.message ?? null, rec.id]
    );

    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    log.error({ err }, 'claimAndSendSms error');
    return false;
  } finally {
    client.release();
  }
}

export async function drainSmsQueue(): Promise<void> {
  const limit = pLimit(5); // Twilio allows 10 req/s; use 5 for safety
  let processed = 0;
  do {
    const tasks = Array.from({ length: config.worker.maxSmsPerBatch }, () => limit(claimAndSendSms));
    const results = await Promise.allSettled(tasks);
    processed = results.filter((r) => r.status === 'fulfilled' && r.value === true).length;
  } while (processed > 0);
}

export function startSmsQueueWorker(): void {
  const pollMs = config.worker.smsQueuePollMs;

  async function poll() {
    try {
      await drainSmsQueue();
    } catch (err) {
      log.error({ err }, 'SMS queue worker error');
    }
    setTimeout(poll, pollMs);
  }

  log.info({ pollMs }, 'SMS queue worker started');
  poll();
}

// ── SMS Notification Queue ────────────────────────────────────────────────

interface SmsNotificationRow {
  id: number;
  to_phone_numbers: string;
  body: string;
  attachments: string | null;
  id_account: number | null;
  id_account_group: number | null;
}

async function processSmsNotification(rec: SmsNotificationRow): Promise<void> {
  const phones = formatPhoneList(rec.to_phone_numbers);
  if (phones.length === 0) {
    log.error({ id: rec.id }, 'No valid phone numbers in SMS notification');
    await pool.query(`UPDATE mailer.sms_notification_queue SET status = -1 WHERE id = $1`, [rec.id]);
    return;
  }

  let body = rec.body;
  if (rec.attachments) {
    const shortUrl = await shortenUrl(rec.attachments);
    body += ` click [${shortUrl}].`;
  }

  const results = await Promise.allSettled(phones.map((phone) => sendSms(phone, body)));
  const anyError = results.some((r) => r.status === 'rejected' || (r.status === 'fulfilled' && r.value.error));
  await pool.query(
    `UPDATE mailer.sms_notification_queue SET status = $1 WHERE id = $2`,
    [anyError ? -1 : 1, rec.id]
  );
}

export async function processSmsNotificationQueue(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<SmsNotificationRow>(
      `SELECT id, to_phone_numbers, body, attachments, id_account, id_account_group
       FROM mailer.sms_notification_queue
       WHERE status = 0
       ORDER BY created_at
       FOR UPDATE SKIP LOCKED`
    );
    if (rows.length === 0) { await client.query('ROLLBACK'); return; }

    // Mark all as processing before releasing lock
    const ids = rows.map((r) => r.id);
    await client.query(
      `UPDATE mailer.sms_notification_queue SET status = 2 WHERE id = ANY($1)`,
      [ids]
    );
    await client.query('COMMIT');

    await Promise.allSettled(rows.map((rec) => processSmsNotification(rec)));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    log.error({ err }, 'processSmsNotificationQueue error');
  } finally {
    client.release();
  }
}

/**
 * Handles an inbound SMS lead reply — logs it and triggers any reply via SP equivalent.
 * Called from the SMS webhook route.
 */
export async function processSmsLeadReply(opts: {
  messageSid: string;
  accountSid: string;
  messagingServiceSid: string | null;
  from: string;
  to: string;
  body: string;
  idAccount: number;
  idAccountGroup: number;
}): Promise<boolean> {
  try {
    await pool.query(
      `INSERT INTO mailer.sms_queue
         (id_account, id_account_group, to_phone_number, body, status)
       VALUES ($1, $2, $3, $4, 1)`,
      [opts.idAccount, opts.idAccountGroup, opts.from, `[REPLY] ${opts.body}`]
    );
    log.info({ from: opts.from, sid: opts.messageSid }, 'SMS lead reply logged');
    return true;
  } catch (err) {
    log.error({ err }, 'processSmsLeadReply error');
    return false;
  }
}

/**
 * Handles acknowledge lead routing SMS reply.
 * Records acknowledgment and sends a confirmation SMS back.
 */
export async function processSmsAcknowledgeLeadRouting(opts: {
  messageSid: string;
  accountSid: string;
  messageServiceSid: string | null;
  from: string;
  to: string;
  body: string;
}): Promise<{ status: boolean }> {
  try {
    const { rows } = await pool.query<{ result_message: string }>(
      `UPDATE mailer.lead_routing
       SET status = 1, acknowledged_at = NOW()
       WHERE LOWER($1) LIKE '%' || LOWER(verification_code) || '%'
         AND status = 0
       RETURNING 'Lead routed successfully' AS result_message`,
      [opts.body]
    );

    const resultMessage = rows[0]?.result_message ?? 'Thank you for acknowledging.';
    const to = formatPhoneE164(opts.from);
    if (to) {
      await sendSms(to, resultMessage);
    }

    return { status: true };
  } catch (err) {
    log.error({ err }, 'processSmsAcknowledgeLeadRouting error');
    return { status: false };
  }
}

/**
 * Handles generic SMS reply — appends to message center log.
 */
export async function processSmsReply(opts: {
  messageSid: string;
  accountSid: string;
  messageServiceSid: string | null;
  from: string;
  to: string;
  body: string;
}): Promise<boolean> {
  try {
    await pool.query(
      `INSERT INTO mailer.sms_queue (to_phone_number, body, status)
       VALUES ($1, $2, 1)`,
      [opts.from, `[INBOUND REPLY] ${opts.body}`]
    );
    log.info({ from: opts.from }, 'SMS reply appended to log');
    return true;
  } catch (err) {
    log.error({ err }, 'processSmsReply error');
    return false;
  }
}
