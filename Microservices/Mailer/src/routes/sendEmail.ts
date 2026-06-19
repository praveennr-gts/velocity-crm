/**
 * Direct email send route (test emails, transactional sends from CRM UI).
 *
 * POST /send-email   — enqueue a transactional email
 * POST /send-sms     — enqueue an SMS
 */
import { Router, Request, Response } from 'express';
import { enqueueEmail } from '../queues/mailQueue.js';
import { pool } from '../db.js';
import { formatPhoneE164 } from '../lib/phone.js';
import { sendSms } from '../lib/sms.js';
import { childLogger } from '../logger.js';

const log = childLogger('routes:sendEmail');
export const sendEmailRouter = Router();

sendEmailRouter.post('/send-email', async (req: Request, res: Response) => {
  const {
    to,
    from,
    replyTo,
    cc,
    bcc,
    subject,
    body,
    bodyText,
    smtpConfigId,
    validationGuid,
    campaignId,
  } = req.body as Record<string, unknown>;

  if (!to || !subject || !body) {
    return res.status(400).json({ error: 'to, subject, and body are required' });
  }

  try {
    const id = await enqueueEmail({
      type: 'transactional',
      to: String(to),
      from: from ? String(from) : undefined,
      replyTo: replyTo ? String(replyTo) : undefined,
      cc: cc ? String(cc) : undefined,
      bcc: bcc ? String(bcc) : undefined,
      subject: String(subject),
      body: String(body),
      bodyText: bodyText ? String(bodyText) : String(body).replace(/<[^>]+>/g, ''),
      smtpConfigId: smtpConfigId ? parseInt(String(smtpConfigId), 10) : undefined,
      validationGuid: validationGuid ? String(validationGuid) : undefined,
      campaignId: campaignId ? parseInt(String(campaignId), 10) : undefined,
    });

    res.status(202).json({ queued: true, id });
  } catch (err) {
    log.error({ err }, 'send-email error');
    res.status(500).json({ error: 'Failed to queue email' });
  }
});

sendEmailRouter.post('/send-sms', async (req: Request, res: Response) => {
  const { to, body, idAccount, idAccountGroup } = req.body as Record<string, unknown>;

  if (!to || !body) {
    return res.status(400).json({ error: 'to and body are required' });
  }

  const phone = formatPhoneE164(String(to));
  if (!phone) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }

  try {
    // Enqueue via sms_queue table for tracked sends
    await pool.query(
      `INSERT INTO mailer.sms_queue (to_phone_number, body, id_account, id_account_group)
       VALUES ($1, $2, $3, $4)`,
      [phone, String(body), idAccount ?? null, idAccountGroup ?? null]
    );

    res.status(202).json({ queued: true });
  } catch (err) {
    log.error({ err }, 'send-sms error');
    res.status(500).json({ error: 'Failed to queue SMS' });
  }
});
