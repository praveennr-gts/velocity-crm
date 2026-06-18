/**
 * Drip Email Queue Processor
 *
 * Replaces dripEmailBacklogWorker.js + dripEmailWorker.js + processDripEmailManager.js.
 *
 * Pipeline:
 *   1. dripEmailBacklog — picks drip campaigns in status=0 (ReadyToProcess),
 *      fetches contacts, builds per-contact backlog rows.
 *   2. dripEmailWorker — picks backlog contact rows, renders template per contact,
 *      enqueues into mail_queue.
 *
 * ProcessStatus codes:
 *   0  = ReadyToProcess
 *   3  = Preparing (fetching contacts)
 *   2  = Processing (rendering + enqueuing per-contact emails)
 *  10  = Sending (all contacts enqueued, awaiting send)
 *   1  = Sent (all emails delivered)
 *  -1  = Failed
 */
import pLimit from 'p-limit';
import { v4 as uuidv4 } from 'uuid';
import { pool, query, queryOne } from '../db.js';
import { renderTemplate, htmlToPlainText, injectClickTracking, mobilePreview } from '../lib/template.js';
import { enqueueEmail } from './mailQueue.js';
import { childLogger } from '../logger.js';
import { config } from '../config.js';

const log = childLogger('dripEmail');

// ── Types ──────────────────────────────────────────────────────────────────

interface DripEmailQueueRow {
  id: number;
  id_campaign: number | null;
  id_account: number | null;
  id_account_group: number | null;
  id_agent: number | null;
  id_website: number | null;
  subject: string;
  body: string;
  from_address: string | null;
  cc_address: string | null;
  bcc_address: string | null;
  reply_to_address: string | null;
  id_smtp_config: number | null;
  contacts_total: number;
  campaign_public_access_url: string | null;
  replace_campaign_public_access_url: boolean;
  email_enable_unsubscription: boolean;
  add_unsubscribe_to_parent_only: boolean;
  unsubscribe: string | null;
  unsubscribe_text: string | null;
  prepend_view_in_browser: boolean;
  view_in_browser_body: string | null;
  view_in_browser_text: string | null;
  powered_by: string | null;
  powered_by_text: string | null;
  track_open: string | null;
  track_open_text: string | null;
  track_click: string | null;
  footer_code: string | null;
  footer_code_text: string | null;
  footer_change: boolean;
  activity_type: string | null;
  activity_comments: string | null;
  id_records: string | null;
  id_contacts: string | null;
  id_status_groups: string | null;
  id_tag_groups: string | null;
  id_lead_type_groups: string | null;
  id_contact_type_groups: string | null;
  exclude_unengaged_contacts: boolean;
  public_access_token: string | null;
  id_account_group_for_account_name: number | null;
  account_name: string | null;
  authentication_token: string | null;
}

interface DripContact {
  IdContact: number | string;
  ContactName: string;
  ContactEmail: string;
  ContactPhone: string | null;
  AgentName: string;
  AgentEmail: string;
  IdAgent: number | string;
  IncludeCCBCC: boolean;
  [key: string]: unknown;
}

interface DripContactRow {
  id: string;
  drip_email_id: number;
  contact_data: DripContact;
}

// ── Phase 1: Build Backlog ─────────────────────────────────────────────────

/**
 * Fetches contacts eligible for the drip campaign via CRM API.
 * Returns an array of DripContact objects.
 */
async function fetchDripContacts(drip: DripEmailQueueRow): Promise<DripContact[]> {
  if (!config.crm.internalToken || !config.crm.apiUrl) {
    log.warn({ dripId: drip.id }, 'CRM API not configured — skipping contact fetch');
    return [];
  }

  const params = new URLSearchParams();
  if (drip.id_contacts)             params.set('idContacts',     drip.id_contacts);
  if (drip.id_status_groups)        params.set('idStatuses',     drip.id_status_groups);
  if (drip.id_tag_groups)           params.set('idTags',         drip.id_tag_groups);
  if (drip.id_lead_type_groups)     params.set('idLeadTypes',    drip.id_lead_type_groups);
  if (drip.id_contact_type_groups)  params.set('idContactTypes', drip.id_contact_type_groups);
  if (drip.id_website)              params.set('idWebsite',      String(drip.id_website));
  if (drip.id_agent)                params.set('idAgent',        String(drip.id_agent));
  if (drip.exclude_unengaged_contacts) params.set('excludeUnengaged', 'true');

  try {
    const res = await fetch(`${config.crm.apiUrl}/internal/drip-contacts?${params}`, {
      headers: { Authorization: `Bearer ${config.crm.internalToken}` },
    });
    if (!res.ok) {
      log.error({ status: res.status, dripId: drip.id }, 'CRM API contact fetch failed');
      return [];
    }
    const contacts = await res.json() as DripContact[];
    return contacts.filter((c) => c.ContactEmail && c.ContactEmail.includes('@'));
  } catch (err) {
    log.error({ err, dripId: drip.id }, 'fetchDripContacts error');
    return [];
  }
}

async function buildDripBacklog(drip: DripEmailQueueRow): Promise<number> {
  const contacts = await fetchDripContacts(drip);
  if (contacts.length === 0) return 0;

  // Dedupe by email
  const seen = new Set<string>();
  const unique = contacts.filter((c) => {
    const email = c.ContactEmail.toLowerCase();
    if (seen.has(email)) return false;
    seen.add(email);
    return true;
  });

  // Mark first contact to include CC/BCC
  unique[0]!.IncludeCCBCC = true;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const contact of unique) {
      await client.query(
        `INSERT INTO mailer.drip_email_contacts (drip_email_id, contact_data)
         VALUES ($1, $2)`,
        [drip.id, JSON.stringify(contact)]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    throw err;
  } finally {
    client.release();
  }

  return unique.length;
}

// ── Phase 2: Render + Enqueue per-contact emails ───────────────────────────

function buildEmailBody(drip: DripEmailQueueRow, contact: DripContact): {
  body: string;
  bodyText: string;
  validationGuid: string;
} {
  const validationGuid = uuidv4();
  let body = renderTemplate(drip.body, contact as Record<string, unknown>);

  // Inject view-in-browser header
  if (drip.prepend_view_in_browser && drip.view_in_browser_body) {
    body = drip.view_in_browser_body + body;
  }

  // Replace campaign public access URL placeholder
  if (drip.replace_campaign_public_access_url && drip.campaign_public_access_url) {
    body = body.replace(/\{CampaignPublicAccessUrl\}/g, drip.campaign_public_access_url);
  }

  // Inject click tracking
  body = body.replace(/\(TrackClick\)/g, drip.track_click ?? '');

  // Add footer
  if (drip.footer_change) {
    body += `<div>${drip.track_open ?? ''}${drip.footer_code ?? ''}${drip.unsubscribe ?? ''}</div><br/>${drip.powered_by ?? ''}`;
  } else {
    body += `<div>${drip.track_open ?? ''}${drip.unsubscribe ?? ''}</div><br/>${drip.powered_by ?? ''}`;
  }

  // Replace validation guid placeholder
  body = body.replace(/\{ValidationGuid\}/g, validationGuid);

  const bodyText = htmlToPlainText(body)
    .replace(/\(TrackClick\)/g, '')
    .replace(/\{ValidationGuid\}/g, validationGuid);

  return { body, bodyText, validationGuid };
}

async function processDripContactRow(row: DripContactRow, drip: DripEmailQueueRow): Promise<void> {
  const contact = row.contact_data;

  // Mark as processing
  await pool.query(
    `UPDATE mailer.drip_email_contacts SET status = 2 WHERE id = $1`,
    [row.id]
  );

  try {
    const fromAddress = drip.from_address ?? `${contact.AgentName} <${contact.AgentEmail}>`;
    const replyTo = drip.reply_to_address ?? contact.AgentEmail;
    const comments = drip.activity_comments ?? '';

    const { body, bodyText, validationGuid } = buildEmailBody(drip, contact);
    const preview = mobilePreview(bodyText);

    // Record campaign email for tracking
    if (drip.id_campaign) {
      await pool.query(
        `INSERT INTO mailer.campaign_emails
           (id_campaign, id_contact, id_agent, id_drip_email,
            id_account_group, id_account, id_website,
            to_address, from_address, subject, validation_guid,
            activity_type, id_records, contact_name, contact_email,
            contact_phone, comments)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::uuid,$12,$13,$14,$15,$16,$17)`,
        [
          drip.id_campaign,
          contact.IdContact ?? null,
          contact.IdAgent ?? null,
          drip.id,
          drip.id_account_group ?? null,
          drip.id_account ?? null,
          drip.id_website ?? null,
          contact.ContactEmail,
          fromAddress,
          drip.subject,
          validationGuid,
          drip.activity_type ?? null,
          drip.id_records ?? null,
          contact.ContactName ?? null,
          contact.ContactEmail,
          contact.ContactPhone ?? null,
          comments,
        ]
      );
    }

    await enqueueEmail({
      type: 'drip',
      to: contact.ContactEmail,
      from: fromAddress,
      replyTo,
      cc: contact.IncludeCCBCC ? (drip.cc_address ?? undefined) : undefined,
      bcc: contact.IncludeCCBCC ? (drip.bcc_address ?? undefined) : undefined,
      subject: drip.subject,
      body,
      bodyText,
      mobilePreview: preview,
      smtpConfigId: drip.id_smtp_config ?? undefined,
      validationGuid,
      campaignId: drip.id_campaign ?? undefined,
      dripEmailId: drip.id,
    });

    await pool.query(`UPDATE mailer.drip_email_contacts SET status = 1 WHERE id = $1`, [row.id]);
  } catch (err) {
    log.error({ err, contactId: row.id, dripId: drip.id }, 'processDripContactRow error');
    await pool.query(`UPDATE mailer.drip_email_contacts SET status = -1 WHERE id = $1`, [row.id]);
  }
}

// ── Backlog worker ─────────────────────────────────────────────────────────

async function claimOneDripBacklog(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query<DripEmailQueueRow>(
      `SELECT * FROM mailer.drip_email_queue
       WHERE status = 0 AND (scheduled_at IS NULL OR scheduled_at <= NOW())
       ORDER BY created_at
       LIMIT 1
       FOR UPDATE SKIP LOCKED`
    );
    if (rows.length === 0) { await client.query('ROLLBACK'); return false; }

    const drip = rows[0]!;
    // Inject click tracking once and persist — Phase 2 re-reads from DB so
    // an in-memory-only change would be lost otherwise.
    const trackedBody = injectClickTracking(drip.body);
    await client.query(
      `UPDATE mailer.drip_email_queue SET status = 3, body = $1, updated_at = NOW() WHERE id = $2`,
      [trackedBody, drip.id]
    );
    await client.query('COMMIT');
    drip.body = trackedBody;

    const contactCount = await buildDripBacklog(drip);
    if (contactCount === 0) {
      await pool.query(
        `UPDATE mailer.drip_email_queue SET status = -1, updated_at = NOW() WHERE id = $1`,
        [drip.id]
      );
      log.warn({ dripId: drip.id }, 'No contacts found for drip campaign');
      return true;
    }

    await pool.query(
      `UPDATE mailer.drip_email_queue
       SET status = 2, contacts_total = $1, updated_at = NOW()
       WHERE id = $2`,
      [contactCount, drip.id]
    );
    log.info({ dripId: drip.id, contactCount }, 'Drip backlog built');
    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    log.error({ err }, 'claimOneDripBacklog error');
    return false;
  } finally {
    client.release();
  }
}

// ── Processing worker ──────────────────────────────────────────────────────

async function claimOneDripContact(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<DripContactRow>(
      `SELECT dc.id, dc.drip_email_id, dc.contact_data
       FROM mailer.drip_email_contacts dc
       JOIN mailer.drip_email_queue dq ON dq.id = dc.drip_email_id
       WHERE dc.status = 0 AND dq.status = 2
       ORDER BY dc.created_at
       LIMIT 1
       FOR UPDATE OF dc SKIP LOCKED`
    );
    if (rows.length === 0) { await client.query('ROLLBACK'); return false; }

    const row = rows[0]!;
    await client.query('COMMIT');

    const drip = await queryOne<DripEmailQueueRow>(
      `SELECT * FROM mailer.drip_email_queue WHERE id = $1`,
      [row.drip_email_id]
    );
    if (!drip) { return false; }

    await processDripContactRow(row, drip);

    // Check if all contacts for this drip have been processed
    const { rows: remaining } = await pool.query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM mailer.drip_email_contacts
       WHERE drip_email_id = $1 AND status = 0`,
      [row.drip_email_id]
    );
    if (parseInt(remaining[0]!.count) === 0) {
      await pool.query(
        `UPDATE mailer.drip_email_queue SET status = 10, updated_at = NOW() WHERE id = $1`,
        [row.drip_email_id]
      );
      log.info({ dripId: row.drip_email_id }, 'All drip contacts enqueued → status=Sending');
    }

    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    log.error({ err }, 'claimOneDripContact error');
    return false;
  } finally {
    client.release();
  }
}

export async function processDripEmailQueue(): Promise<void> {
  // Phase 1: build backlogs for any ready campaigns
  let backlogProcessed: number;
  do {
    const tasks = Array.from({ length: 3 }, () => claimOneDripBacklog());
    const results = await Promise.allSettled(tasks);
    backlogProcessed = results.filter((r) => r.status === 'fulfilled' && r.value === true).length;
  } while (backlogProcessed > 0);

  // Phase 2: process contact rows with concurrency
  const limit = pLimit(config.worker.maxEmailsPerBatch);
  let contactProcessed: number;
  do {
    const tasks = Array.from({ length: config.worker.maxEmailsPerBatch }, () =>
      limit(claimOneDripContact)
    );
    const results = await Promise.allSettled(tasks);
    contactProcessed = results.filter((r) => r.status === 'fulfilled' && r.value === true).length;
  } while (contactProcessed > 0);
}

export function startDripEmailWorker(): void {
  const pollMs = config.worker.dripQueuePollMs;

  async function poll() {
    try {
      await processDripEmailQueue();
    } catch (err) {
      log.error({ err }, 'Drip email worker error');
    }
    setTimeout(poll, pollMs);
  }

  log.info({ pollMs }, 'Drip email worker started');
  poll();
}
