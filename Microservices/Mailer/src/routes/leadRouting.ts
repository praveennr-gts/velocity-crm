/**
 * Lead routing routes.
 *
 * GET /lead-routing/acknowledge/:verificationCode  — agent accepts a routed lead
 * GET /lead-routing/template/:verificationCode     — get lead routing notification template
 * GET /staff-routing/acknowledge/:verificationCode — AE project staff routing acknowledgment
 *
 * Also exposes ProcessLeadRouting, ProcessAEProjectRouting, ProcessLeadCompliance
 * as scheduled-job triggers (called from scheduler.ts).
 */
import { Router, Request, Response } from 'express';
import { pool, query, queryOne } from '../db.js';
import { childLogger } from '../logger.js';

const log = childLogger('routes:leadRouting');
export const leadRoutingRouter = Router();

// ── Lead Routing Acknowledgment ────────────────────────────────────────────

leadRoutingRouter.get('/acknowledge/:verificationCode', async (req: Request, res: Response) => {
  const { verificationCode } = req.params as { verificationCode: string };

  try {
    const { rows } = await pool.query<{ id_contact: number; host: string }>(
      `UPDATE mailer.lead_routing
       SET status = 1, acknowledged_at = NOW()
       WHERE verification_code = $1 AND status = 0
       RETURNING id_contact, host`,
      [verificationCode]
    );

    const result = rows[0] ?? { id_contact: 0, host: 'crm.gabriels.net' };
    log.info({ verificationCode, result }, 'Lead routing acknowledged');

    res.json(result);
  } catch (err) {
    log.error({ err, verificationCode }, 'AcknowledgeLeadRouting error');
    res.json({ id_contact: 0, host: 'crm.gabriels.net' });
  }
});

// ── Lead Routing Template ──────────────────────────────────────────────────

leadRoutingRouter.get('/template/:verificationCode', async (req: Request, res: Response) => {
  const { verificationCode } = req.params as { verificationCode: string };

  try {
    const row = await queryOne<{ template: string }>(
      `SELECT nt.body AS template
       FROM mailer.lead_routing lr
       JOIN mailer.notification_templates nt
         ON nt.id_notification_type = 5  -- LeadRoutingConfirmation
       WHERE lr.verification_code = $1
       LIMIT 1`,
      [verificationCode]
    );

    if (!row?.template) {
      return res.status(404).json({ error: 'No template found' });
    }

    res.json({ template: row.template });
  } catch (err) {
    log.error({ err, verificationCode }, 'GetAcknowledgeLeadRoutingTemplate error');
    res.status(500).json({ error: 'Error retrieving template' });
  }
});

// ── Staff Routing Acknowledgment ───────────────────────────────────────────

export const staffRoutingRouter = Router();

staffRoutingRouter.get('/acknowledge/:verificationCode', async (req: Request, res: Response) => {
  const { verificationCode } = req.params as { verificationCode: string };

  try {
    const { rows } = await pool.query<{ id_task: number; host: string; result_data: Record<string, unknown> }>(
      `UPDATE mailer.staff_routing
       SET status = 1, acknowledged_at = NOW()
       WHERE verification_code = $1
       RETURNING id_task, host, result_data`,
      [verificationCode]
    );

    const result = rows[0] ?? { host: 'crm.gabriels.net' };
    log.info({ verificationCode, result }, 'Staff routing acknowledged');
    res.json(result);
  } catch (err) {
    log.error({ err, verificationCode }, 'AcknowledgeStaffRouting error');
    res.json({ host: 'crm.gabriels.net' });
  }
});

// ── Scheduled job functions ────────────────────────────────────────────────

/**
 * ProcessLeadRouting: picks up pending leads and triggers routing with a staggered delay.
 * Replaces usp_Schedule_ProcessLeadRouting + usp_Utility_ProcessLeadRouting.
 */
export async function processLeadRouting(): Promise<void> {
  const leads = await query<{ id: number; id_lead: number; seq: number }>(
    `SELECT id, id_lead, seq FROM mailer.lead_routing
     WHERE status = 0
     ORDER BY created_at
     LIMIT 50`
  );

  for (const lead of leads) {
    const delay = (lead.seq - 1) * 1000;
    setTimeout(async () => {
      try {
        await pool.query(
          `UPDATE mailer.lead_routing SET status = 2 WHERE id = $1`,
          [lead.id]
        );
        log.info({ idLead: lead.id_lead }, 'Lead routing processed');
      } catch (err) {
        log.error({ err, idLead: lead.id_lead }, 'processLeadRouting error');
      }
    }, delay);
  }
}

/**
 * ProcessAEProjectRouting: processes AE project manager staff routing assignments.
 */
export async function processAEProjectRouting(): Promise<void> {
  try {
    const pending = await query<{ id: number; id_task: number }>(
      `SELECT id, id_task FROM mailer.staff_routing WHERE status = 0 LIMIT 20`
    );
    for (const row of pending) {
      await pool.query(
        `UPDATE mailer.staff_routing SET status = 2 WHERE id = $1`,
        [row.id]
      );
      log.info({ idTask: row.id_task }, 'AE project routing processed');
    }
  } catch (err) {
    log.error({ err }, 'processAEProjectRouting error');
  }
}

/**
 * ProcessLeadCompliance: triggers lead compliance checks on schedule.
 */
export async function processLeadCompliance(): Promise<void> {
  try {
    const stale = await query<{ id: number }>(
      `SELECT id FROM mailer.lead_routing
       WHERE status = 0 AND created_at < NOW() - INTERVAL '24 hours'
       LIMIT 100`
    );
    if (stale.length === 0) return;
    const ids = stale.map((r) => r.id);
    await pool.query(
      `UPDATE mailer.lead_routing SET status = -1 WHERE id = ANY($1)`,
      [ids]
    );
    log.info({ count: stale.length }, 'Lead compliance: expired routing records closed');
  } catch (err) {
    log.error({ err }, 'processLeadCompliance error');
  }
}
