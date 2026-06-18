/**
 * Email tracking routes.
 *
 * GET /track/:validationGuid/open.gif     — email open pixel
 * GET /track/:validationGuid/click/:url   — email click redirect
 * GET /track/:validationGuid/mk-automation — marketing automation open track
 */
import { Router, Request, Response } from 'express';
import { pool, queryOne } from '../db.js';
import { childLogger } from '../logger.js';

const log = childLogger('routes:tracking');
export const trackingRouter = Router();

// 1×1 transparent GIF
const TRACKING_PIXEL = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

async function logTrackingEvent(
  validationGuid: string,
  action: string,
  redirectUrl: string | null,
  listingId: string | null,
  req: Request
): Promise<string | null> {
  try {
    // Look up the campaign email for this guid
    const campaign = await queryOne<{ id_campaign: number; id_contact: number; id_agent: number }>(
      `SELECT id_campaign, id_contact, id_agent FROM mailer.campaign_emails
       WHERE validation_guid = $1::uuid LIMIT 1`,
      [validationGuid]
    );

    // Record tracking event
    await pool.query(
      `INSERT INTO mailer.email_tracking
         (validation_guid, action, redirect_url, listing_id, ip_address, user_agent)
       VALUES ($1::uuid, $2, $3, $4, $5, $6)`,
      [
        validationGuid,
        action,
        redirectUrl,
        listingId,
        req.ip,
        req.headers['user-agent'] ?? null,
      ]
    );

    // Update campaign email stats
    if (campaign) {
      if (action === 'open') {
        await pool.query(
          `UPDATE mailer.campaign_emails
           SET validation_status = COALESCE(validation_status, 0) + 1
           WHERE validation_guid = $1::uuid`,
          [validationGuid]
        );
      } else if (action === 'click') {
        await pool.query(
          `UPDATE mailer.campaign_emails
           SET validation_status = COALESCE(validation_status, 0) + 10
           WHERE validation_guid = $1::uuid`,
          [validationGuid]
        );
      }
    }

    // Return custom tracking data if available
    const row = await queryOne<{ custom_tracking: string }>(
      `SELECT custom_tracking FROM mailer.email_tracking
       WHERE validation_guid = $1::uuid AND action = $2
       ORDER BY created_at DESC LIMIT 1`,
      [validationGuid, action]
    );
    return row?.custom_tracking ?? null;
  } catch (err) {
    log.error({ err, validationGuid, action }, 'logTrackingEvent error');
    return null;
  }
}

trackingRouter.get('/:validationGuid/open.gif', async (req: Request, res: Response) => {
  const { validationGuid } = req.params as { validationGuid: string };

  await logTrackingEvent(validationGuid, 'open', null, null, req);

  res.setHeader('Content-Type', 'image/gif');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.send(TRACKING_PIXEL);
});

trackingRouter.get('/:validationGuid/click/:redirect', async (req: Request, res: Response) => {
  const { validationGuid, redirect } = req.params as { validationGuid: string; redirect: string };
  const listingId = req.query['listingid'] as string | undefined;

  let targetUrl: string;
  try {
    targetUrl = decodeURIComponent(redirect);
  } catch {
    targetUrl = redirect;
  }

  await logTrackingEvent(validationGuid, 'click', targetUrl, listingId ?? null, req);

  res.redirect(302, targetUrl);
});

trackingRouter.get('/:validationGuid/mk-automation', async (req: Request, res: Response) => {
  const { validationGuid } = req.params as { validationGuid: string };

  try {
    await pool.query(
      `INSERT INTO mailer.email_tracking (validation_guid, action, ip_address, user_agent)
       VALUES ($1::uuid, 'mk-automation', $2, $3)
       ON CONFLICT DO NOTHING`,
      [validationGuid, req.ip, req.headers['user-agent'] ?? null]
    );
  } catch (err) {
    log.error({ err, validationGuid }, 'mk-automation tracking error');
  }

  res.status(200).send('');
});
