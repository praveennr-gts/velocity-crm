/**
 * Email provider notification webhooks.
 *
 * POST /ses-notifications       — AWS SES bounce/complaint/delivery events
 * POST /sendgrid-notifications  — SendGrid event webhooks
 *
 * Both handlers log the event and update campaign_emails validation_status
 * to flag bounces and complaints (replaces sesNotificationsHandler.js +
 * sendGridNotificationsHandler.js).
 */
import { Router, Request, Response } from 'express';
import { pool } from '../db.js';
import { childLogger } from '../logger.js';

const log = childLogger('routes:notifications');
export const notificationsRouter = Router();

// ── SES Notifications ─────────────────────────────────────────────────────

interface SesMessage {
  notificationType?: string;
  eventType?: string;
  bounce?: { bouncedRecipients: Array<{ emailAddress: string }>; bounceType: string };
  complaint?: { complainedRecipients: Array<{ emailAddress: string }> };
  mail?: { messageId: string; destination: string[] };
}

async function handleSesEvent(notification: SesMessage): Promise<void> {
  const eventType = (notification.notificationType ?? notification.eventType ?? '').toLowerCase();

  await pool.query(
    `INSERT INTO mailer.ses_events (event_type, message_id, raw_payload)
     VALUES ($1, $2, $3)`,
    [eventType, notification.mail?.messageId ?? null, JSON.stringify(notification)]
  );

  if (eventType === 'bounce') {
    const recipients = notification.bounce?.bouncedRecipients.map((r) => r.emailAddress) ?? [];
    for (const email of recipients) {
      await pool.query(
        `UPDATE mailer.campaign_emails
         SET validation_status = -1
         WHERE to_address = $1 AND id_message = $2`,
        [email, notification.mail?.messageId ?? '']
      );
    }
    log.info({ recipients, type: notification.bounce?.bounceType }, 'SES bounce processed');
  }

  if (eventType === 'complaint') {
    const recipients = notification.complaint?.complainedRecipients.map((r) => r.emailAddress) ?? [];
    for (const email of recipients) {
      await pool.query(
        `UPDATE mailer.campaign_emails
         SET validation_status = -2
         WHERE to_address = $1`,
        [email]
      );
      // Also add to unsubscribes
      await pool.query(
        `INSERT INTO mailer.email_unsubscribes (validation_guid, contact_email, unsubscribed_from)
         SELECT validation_guid, $1, 'complaint'
         FROM mailer.campaign_emails
         WHERE to_address = $1
         LIMIT 1
         ON CONFLICT DO NOTHING`,
        [email]
      );
    }
    log.info({ recipients }, 'SES complaint processed');
  }
}

notificationsRouter.post('/ses-notifications', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;

    // SNS wraps the SES message as a JSON string in body.Message
    let message: SesMessage;
    if (body['Type'] === 'SubscriptionConfirmation') {
      log.info({ subscribeUrl: body['SubscribeURL'] }, 'SNS subscription confirmation received');
      return res.status(200).send('OK');
    }

    if (typeof body['Message'] === 'string') {
      message = JSON.parse(body['Message']) as SesMessage;
    } else {
      message = body as SesMessage;
    }

    await handleSesEvent(message);
    res.status(200).send('OK');
  } catch (err) {
    log.error({ err }, 'SES notification handler error');
    res.status(200).send('OK'); // Always return 200 to SES/SNS
  }
});

// ── SendGrid Notifications ────────────────────────────────────────────────

interface SendGridEvent {
  event: string;
  email: string;
  sg_message_id?: string;
  timestamp?: number;
  [key: string]: unknown;
}

notificationsRouter.post('/sendgrid-notifications', async (req: Request, res: Response) => {
  try {
    const events = Array.isArray(req.body) ? req.body as SendGridEvent[] : [req.body as SendGridEvent];

    for (const event of events) {
      await pool.query(
        `INSERT INTO mailer.sendgrid_events (event_type, email, sg_message_id, raw_payload)
         VALUES ($1, $2, $3, $4)`,
        [event.event, event.email, event.sg_message_id ?? null, JSON.stringify(event)]
      );

      if (event.event === 'bounce' || event.event === 'dropped') {
        await pool.query(
          `UPDATE mailer.campaign_emails
           SET validation_status = -1
           WHERE to_address = $1`,
          [event.email]
        );
        log.info({ email: event.email, event: event.event }, 'SendGrid bounce logged');
      }

      if (event.event === 'spamreport' || event.event === 'unsubscribe') {
        await pool.query(
          `UPDATE mailer.campaign_emails
           SET validation_status = -2
           WHERE to_address = $1`,
          [event.email]
        );
        await pool.query(
          `INSERT INTO mailer.email_unsubscribes
             (validation_guid, contact_email, unsubscribed_from)
           SELECT validation_guid, $1, $2
           FROM mailer.campaign_emails
           WHERE to_address = $1
           LIMIT 1
           ON CONFLICT DO NOTHING`,
          [event.email, event.event]
        );
        log.info({ email: event.email, event: event.event }, 'SendGrid unsubscribe logged');
      }
    }

    res.status(200).send('OK');
  } catch (err) {
    log.error({ err }, 'SendGrid notification handler error');
    res.status(200).send('OK'); // Always return 200 to SendGrid
  }
});
