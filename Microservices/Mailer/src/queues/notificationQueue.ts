/**
 * Notification Email Queue Processor
 *
 * Replaces notificationBacklogWorker.js + processManager.js ProcessNotificationEmailByIdNotificationType.
 *
 * Notification types (matches legacy NotificationType enum):
 *   1  = SignUp               14 = ListingShowingFeedback
 *   2  = PasswordReset        15 = RequestForLeadUpdate
 *   3  = Support              16 = LeadReassign
 *   4  = NewLead              17 = ContactTypeMatchNotification
 *   5  = LeadRoutingConfirmation  18 = CrossMarketingNotification
 *   6  = MissedLeadRouting    20 = CreatePropertyWebsiteRequest
 *   7  = ListingShowingNotification  21 = LoginFromEmail
 *   9  = RequestLoginSupport   22 = SylviaReassignment
 *  10  = RequestContactsDownload  100 = (processed by SP, skip)
 */
import pLimit from 'p-limit';
import { pool, query, queryOne } from '../db.js';
import { sendMail } from '../lib/smtp.js';
import { renderTemplate, htmlToPlainText } from '../lib/template.js';
import { childLogger } from '../logger.js';
import { config } from '../config.js';
import { enqueueEmail } from './mailQueue.js';

const log = childLogger('notificationQueue');

export const NotificationType = {
  SignUp:                        1,
  PasswordReset:                 2,
  Support:                       3,
  NewLead:                       4,
  LeadRoutingConfirmation:       5,
  MissedLeadRouting:             6,
  ListingShowingNotification:    7,
  RequestLoginSupport:           9,
  RequestContactsDownload:       10,
  ListingShowingFeedback:        14,
  RequestForLeadUpdate:          15,
  LeadReassign:                  16,
  ContactTypeMatchNotification:  17,
  CrossMarketingNotification:    18,
  CreatePropertyWebsiteRequest:  20,
  LoginFromEmail:                21,
  SylviaReassignment:            22,
} as const;

const DisplayShowingStatus: Record<number, string> = {
  1: 'Scheduled - Agent Approved',
  2: 'Scheduled - Owner/Tenant Approved',
  3: 'Scheduled - No Approval Necessary',
  4: 'Scheduled - See Note',
  5: 'Scheduled - Transferred to Agent',
  6: 'Follow-up - Left Owner Message',
  7: 'Follow-up - Transferred To Agent',
  8: 'Follow-up - See Note',
};

// ── Template cache ─────────────────────────────────────────────────────────

interface NotificationTemplate {
  id: number;
  id_notification_type: number;
  id_account: number;
  id_account_group: number;
  subject: string;
  body: string;
  default_from: string | null;
  default_cc: string | null;
  default_bcc: string | null;
  id_smtp_config: number | null;
}

type TemplateMap = Map<string, NotificationTemplate>;
let _templateCache: TemplateMap | null = null;

async function getTemplates(): Promise<TemplateMap> {
  if (_templateCache) return _templateCache;

  const rows = await query<NotificationTemplate>(
    `SELECT id, id_notification_type, id_account, id_account_group,
            subject, body, default_from, default_cc, default_bcc, id_smtp_config
     FROM mailer.notification_templates`
  );

  const map = new Map<string, NotificationTemplate>();
  for (const row of rows) {
    const key = `${row.id_notification_type}|${row.id_account}|${row.id_account_group}`;
    map.set(key, row);
  }

  _templateCache = map;

  // Invalidate cache every 5 min
  setTimeout(() => { _templateCache = null; }, 5 * 60 * 1000);

  return map;
}

function resolveTemplate(
  templates: TemplateMap,
  idNotificationType: number,
  idAccount: number,
  idAccountGroup: number
): NotificationTemplate | null {
  return (
    templates.get(`${idNotificationType}|${idAccount}|${idAccountGroup}`) ??
    templates.get(`${idNotificationType}|0|${idAccountGroup}`) ??
    templates.get(`${idNotificationType}|0|0`) ??
    null
  );
}

// ── Notification row shape ─────────────────────────────────────────────────

interface NotificationEmailRow {
  id: number;
  id_notification_type: number;
  id_account: number;
  id_account_group: number;
  id_lead: number | null;
  id_user: number | null;
  id_agent: number | null;
  agent_email: string | null;
  agent_name: string | null;
  subject: string | null;
  notification_data: Record<string, unknown> | null;
}

async function buildNotificationData(
  rec: NotificationEmailRow
): Promise<Record<string, unknown>> {
  const base: Record<string, unknown> = { ...rec, ...(rec.notification_data ?? {}) };
  const t = rec.id_notification_type;

  if (
    t === NotificationType.SignUp ||
    t === NotificationType.PasswordReset ||
    t === NotificationType.RequestLoginSupport ||
    t === NotificationType.RequestContactsDownload ||
    t === NotificationType.ContactTypeMatchNotification ||
    t === NotificationType.CrossMarketingNotification ||
    t === NotificationType.CreatePropertyWebsiteRequest ||
    t === NotificationType.LoginFromEmail
  ) {
    return base;
  }

  if (
    t === NotificationType.ListingShowingNotification ||
    t === NotificationType.ListingShowingFeedback
  ) {
    const showingStatusId = (base.id_showing_status_option as number) ?? 0;
    base.showing_status = DisplayShowingStatus[showingStatusId] ?? '';

    if (base.showing_agent_extra_info) {
      try {
        const extra = JSON.parse(base.showing_agent_extra_info as string);
        if (Array.isArray(extra)) {
          const company = extra.find(
            (o: Record<string, string>) =>
              o.control === 'other' &&
              o.othername?.toLowerCase() === 'company' &&
              o.othervalue
          );
          if (company) base.showing_agent_company = company.othervalue;
        }
      } catch { /* ignore parse errors */ }
    }
    return base;
  }

  if (
    t === NotificationType.NewLead ||
    t === NotificationType.LeadReassign ||
    t === NotificationType.LeadRoutingConfirmation ||
    t === NotificationType.MissedLeadRouting ||
    t === NotificationType.SylviaReassignment
  ) {
    if (rec.id_lead) {
      const listings = await getContactedListings(rec.id_lead);
      const saved = await getSavedListings(rec.id_user);
      return { ...base, ...listings, ...saved };
    }
    return base;
  }

  if (t === NotificationType.RequestForLeadUpdate && rec.id_lead) {
    const activities = await getLeadActivities(rec.id_lead);
    const activityLookup = await getActivityTypeLookup(rec.id_account, rec.id_account_group);
    const enriched = activities.map((a) => ({
      ...a,
      activity_type: activityLookup[a.activity_type] ?? a.activity_type,
      activity_date: a.date_created ? new Date(a.date_created).toLocaleDateString('en-US') : '',
    }));
    if (rec.notification_data?.lead_date_last_active) {
      base.lead_date_last_active = new Date(
        rec.notification_data.lead_date_last_active as string
      ).toLocaleDateString('en-US');
    }
    return { ...base, lead_activities: enriched };
  }

  return base;
}

// ── DB helpers (replaces stored procedure calls) ───────────────────────────

async function getContactedListings(idLead: number) {
  const rows = await query<Record<string, unknown>>(
    `SELECT id_record, record_type, date_created, property_link, seo_url
     FROM mailer.lead_contacted_listings
     WHERE id_lead = $1`,
    [idLead]
  );
  const processed = rows.map((r): Record<string, unknown> => ({
    ...r,
    date_created: r.date_created
      ? new Date(r.date_created as string).toLocaleString('en-US')
      : '',
    seo_url: r.property_link || (r.seo_url ? `http://${r.seo_url}` : '#'),
  }));
  return {
    contact_listings: processed.filter((r) => !String(r.id_record).toLowerCase().startsWith('formsubmission-')),
    form_submission: processed.filter((r) => String(r.id_record).toLowerCase().startsWith('formsubmission-')),
  };
}

async function getSavedListings(idUser: number | null) {
  if (!idUser) return { saved_listings: [] };
  const rows = await query<Record<string, unknown>>(
    `SELECT id_record, date_created, seo_url
     FROM mailer.lead_saved_listings
     WHERE id_user = $1 AND entry_type = 'Listing'`,
    [idUser]
  );
  const processed = rows.map((r): Record<string, unknown> => ({
    ...r,
    date_created: r.date_created
      ? new Date(r.date_created as string).toLocaleString('en-US')
      : '',
    seo_url: r.seo_url ? `http://${r.seo_url}` : '#',
  }));
  return { saved_listings: processed };
}

async function getLeadActivities(idLead: number) {
  return query<{ activity_type: string; date_created: string }>(
    `SELECT activity_type, date_created
     FROM mailer.lead_activities
     WHERE id_lead = $1
     ORDER BY date_created DESC
     LIMIT 20`,
    [idLead]
  );
}

const activityLookupCache = new Map<string, Record<string, string>>();

async function getActivityTypeLookup(idAccount: number, idAccountGroup: number): Promise<Record<string, string>> {
  const cacheKey = `${idAccount}|${idAccountGroup}`;
  if (activityLookupCache.has(cacheKey)) return activityLookupCache.get(cacheKey)!;

  const rows = await query<{ type: string; description: string }>(
    `SELECT type, description FROM mailer.activity_types
     WHERE id_account = $1 AND id_account_group = $2`,
    [idAccount, idAccountGroup]
  );
  const lookup: Record<string, string> = {};
  for (const r of rows) lookup[r.type] = r.description;
  activityLookupCache.set(cacheKey, lookup);
  return lookup;
}

// ── Core notification processor ────────────────────────────────────────────

async function processNotificationRecord(rec: NotificationEmailRow): Promise<void> {
  const t = rec.id_notification_type;

  // Type 100 is handled directly by the application — skip here
  if (t === 100) {
    await pool.query(`UPDATE mailer.notification_email SET status = 1 WHERE id = $1`, [rec.id]);
    return;
  }

  try {
    const templates = await getTemplates();
    const template = resolveTemplate(templates, t, rec.id_account, rec.id_account_group);

    if (!template) {
      log.error({ id: rec.id, type: t }, 'No notification template found');
      await pool.query(`UPDATE mailer.notification_email SET status = -1 WHERE id = $1`, [rec.id]);
      return;
    }

    const notificationData = await buildNotificationData(rec);

    const body = renderTemplate(template.body, notificationData);
    const bodyText = htmlToPlainText(body);

    const smtpConfigId = template.id_smtp_config ?? config.notification.smtpConfigId;
    const isDevEnv = config.isDev;

    let subject = template.subject + (isDevEnv ? ` [${t}]` : '');
    let toAddress = rec.agent_email ?? '';
    let fromAddress = template.default_from ?? 'Velocity CRM <crm@gabriels.net>';
    let replyTo = (notificationData.user_provided_email as string) ?? '';
    let cc = template.default_cc ?? undefined;
    const bcc = template.default_bcc ?? undefined;

    if (t === NotificationType.ListingShowingFeedback) {
      toAddress = (notificationData.showing_agent_email as string) ?? toAddress;
      fromAddress = template.default_from ?? `${rec.agent_name ?? ''} <crm@gabriels.net>`;
      replyTo = rec.agent_email ?? '';
      cc = isDevEnv
        ? config.notification.redirectEmail
        : `${rec.agent_email},${template.default_cc ?? ''}`;
    } else if (t === NotificationType.Support || t === NotificationType.RequestLoginSupport) {
      const userEmail = notificationData.user_provided_email as string | undefined;
      fromAddress = userEmail
        ? `${(notificationData.name as string) ?? ''} <${userEmail}>`
        : fromAddress;
      replyTo = '';
    } else if (t === NotificationType.ContactTypeMatchNotification) {
      subject = (notificationData.subject as string) ?? subject;
      toAddress = (notificationData.to_email as string) ?? toAddress;
      fromAddress = (notificationData.from_email as string) ?? fromAddress;
      replyTo = '';
    }

    if (isDevEnv) {
      toAddress = config.notification.redirectEmail;
    }

    await enqueueEmail({
      type: 'notification',
      to: toAddress,
      from: fromAddress,
      replyTo: replyTo || undefined,
      cc,
      bcc,
      subject,
      body,
      bodyText,
      smtpConfigId,
      notificationEmailId: rec.id,
    });

    await pool.query(
      `UPDATE mailer.notification_email SET status = 10, updated_at = NOW() WHERE id = $1`,
      [rec.id]
    );
  } catch (err) {
    log.error({ err, id: rec.id }, 'processNotificationRecord error');
    await pool.query(
      `UPDATE mailer.notification_email SET status = -1, error_message = $1, updated_at = NOW() WHERE id = $2`,
      [(err as Error).message, rec.id]
    );
  }
}

async function claimOneNotification(): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<NotificationEmailRow>(
      `SELECT id, id_notification_type, id_account, id_account_group,
              id_lead, id_user, id_agent, agent_email, agent_name,
              subject, notification_data
       FROM mailer.notification_email
       WHERE status = 0
       ORDER BY created_at
       LIMIT 1
       FOR UPDATE SKIP LOCKED`
    );
    if (rows.length === 0) { await client.query('ROLLBACK'); return false; }

    const rec = rows[0]!;
    await client.query(
      `UPDATE mailer.notification_email SET status = 3, updated_at = NOW() WHERE id = $1`,
      [rec.id]
    );
    await client.query('COMMIT');

    await processNotificationRecord(rec);
    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    log.error({ err }, 'claimOneNotification error');
    return false;
  } finally {
    client.release();
  }
}

export async function processNotificationQueueBatch(): Promise<void> {
  const limit = pLimit(5);
  let processed: number;
  do {
    const tasks = Array.from({ length: 10 }, () => limit(claimOneNotification));
    const results = await Promise.allSettled(tasks);
    processed = results.filter((r) => r.status === 'fulfilled' && r.value === true).length;
  } while (processed > 0);
}

export function startNotificationQueueWorker(): void {
  const pollMs = config.worker.notificationQueuePollMs;

  async function poll() {
    try {
      await processNotificationQueueBatch();
    } catch (err) {
      log.error({ err }, 'Notification queue worker error');
    }
    setTimeout(poll, pollMs);
  }

  log.info({ pollMs }, 'Notification queue worker started');
  poll();
}

/**
 * Enqueues a notification email directly (called by application code).
 */
export async function enqueueNotification(opts: {
  idNotificationType: number;
  idAccount: number;
  idAccountGroup: number;
  idLead?: number;
  idUser?: number;
  idAgent?: number;
  agentEmail?: string;
  agentName?: string;
  subject?: string;
  notificationData?: Record<string, unknown>;
}): Promise<number> {
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO mailer.notification_email
       (id_notification_type, id_account, id_account_group, id_lead, id_user,
        id_agent, agent_email, agent_name, subject, notification_data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING id`,
    [
      opts.idNotificationType,
      opts.idAccount,
      opts.idAccountGroup,
      opts.idLead ?? null,
      opts.idUser ?? null,
      opts.idAgent ?? null,
      opts.agentEmail ?? null,
      opts.agentName ?? null,
      opts.subject ?? null,
      opts.notificationData ? JSON.stringify(opts.notificationData) : null,
    ]
  );
  return rows[0]!.id;
}
