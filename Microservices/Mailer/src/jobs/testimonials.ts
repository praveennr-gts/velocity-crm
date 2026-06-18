/**
 * Testimonial Queue Processor
 *
 * Replaces processTestimonialManager.js.
 * Fetches pending testimonials, renders email template, sends via mail queue.
 */
import { pool, query, queryOne } from '../db.js';
import { renderTemplate, htmlToPlainText } from '../lib/template.js';
import { enqueueEmail } from '../queues/mailQueue.js';
import { childLogger } from '../logger.js';

const log = childLogger('jobs:testimonials');

interface TestimonialRow {
  id: number;
  id_testimonial: number;
  data: Record<string, unknown> | null;
  template_key: string | null;
}

interface TestimonialTemplate {
  id: number;
  body: string;
  subject: string;
  default_from: string | null;
  default_cc: string | null;
  id_smtp_config: number | null;
}

let _templates: Map<string, TestimonialTemplate> | null = null;

async function getTestimonialTemplates(): Promise<Map<string, TestimonialTemplate>> {
  if (_templates) return _templates;

  const rows = await query<TestimonialTemplate & { template_key: string }>(
    `SELECT nt.id, nt.body, nt.subject, nt.default_from, nt.default_cc, nt.id_smtp_config,
            COALESCE(nt.id_notification_type::text, 'default') AS template_key
     FROM mailer.notification_templates nt
     WHERE nt.id_notification_type IN (50, 51, 52) -- testimonial types
     ORDER BY nt.id`
  );

  const map = new Map<string, TestimonialTemplate>();
  for (const row of rows) {
    map.set(row.template_key, row);
  }
  _templates = map;
  setTimeout(() => { _templates = null; }, 5 * 60_000);
  return map;
}

async function processTestimonialRecord(rec: TestimonialRow, tpl: TestimonialTemplate): Promise<void> {
  try {
    const data = rec.data ?? {};
    const body = renderTemplate(tpl.body, data);
    const bodyText = htmlToPlainText(body);
    const toAddress = String(data['agent_email'] ?? data['AgentEmail'] ?? '');

    if (!toAddress) {
      log.warn({ id: rec.id }, 'Testimonial record missing agent email');
      await pool.query(
        `UPDATE mailer.testimonial_queue SET status = -1 WHERE id = $1`,
        [rec.id]
      );
      return;
    }

    await enqueueEmail({
      type: 'testimonial',
      to: toAddress,
      from: tpl.default_from ?? undefined,
      cc: tpl.default_cc ?? undefined,
      subject: tpl.subject,
      body,
      bodyText,
      smtpConfigId: tpl.id_smtp_config ?? undefined,
    });

    await pool.query(
      `UPDATE mailer.testimonial_queue SET status = 1, processed_at = NOW() WHERE id = $1`,
      [rec.id]
    );
  } catch (err) {
    log.error({ err, id: rec.id }, 'processTestimonialRecord error');
    await pool.query(
      `UPDATE mailer.testimonial_queue
       SET status = -1, error_message = $1
       WHERE id = $2`,
      [(err as Error).message, rec.id]
    );
  }
}

export async function processTestimonials(): Promise<void> {
  const templates = await getTestimonialTemplates();
  if (templates.size === 0) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<TestimonialRow>(
      `SELECT id, id_testimonial, data, template_key
       FROM mailer.testimonial_queue
       WHERE status = 0
       ORDER BY created_at
       LIMIT 20
       FOR UPDATE SKIP LOCKED`
    );
    if (rows.length === 0) { await client.query('ROLLBACK'); return; }

    const ids = rows.map((r) => r.id);
    await client.query(
      `UPDATE mailer.testimonial_queue SET status = 2 WHERE id = ANY($1)`,
      [ids]
    );
    await client.query('COMMIT');

    const defaultTemplate = templates.get('default') ?? templates.values().next().value;

    for (const rec of rows) {
      const tpl = (rec.template_key && templates.get(rec.template_key)) ?? defaultTemplate;
      if (!tpl) {
        await pool.query(`UPDATE mailer.testimonial_queue SET status = -1 WHERE id = $1`, [rec.id]);
        continue;
      }
      await processTestimonialRecord(rec, tpl);
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    log.error({ err }, 'processTestimonials batch error');
  } finally {
    client.release();
  }
}
