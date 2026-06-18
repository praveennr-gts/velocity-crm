/**
 * Message Queue Processor
 *
 * Replaces processManager.js ProcessMessageQueue.
 * Dispatches messages to agents via email (MessageVia=10) or SMS (MessageVia=20).
 */
import { pool, query } from '../db.js';
import { sendSms } from '../lib/sms.js';
import { formatPhoneE164 } from '../lib/phone.js';
import { enqueueEmail } from './mailQueue.js';
import { childLogger } from '../logger.js';

const log = childLogger('messageQueue');

interface MessageQueueRow {
  id: number;
  id_account: number | null;
  id_account_group: number | null;
  id_app_user_context: number | null;
  id_agents: string;
  message_via: number;
  body: string;
  authentication_token: string | null;
}

interface AgentRow {
  id_agent: number;
  agent_name_first: string;
  agent_name_last: string;
  agent_email: string;
  agent_phone_mobile: string | null;
  agent_phone_primary: string | null;
  id_notification_preference: number;
  id_account: number;
  id_account_group: number;
}

async function getAgents(
  idAccountGroup: number | null,
  idAccount: number | null,
  mode: number
): Promise<AgentRow[]> {
  const conditions: string[] = ['1=1'];
  const params: unknown[] = [];

  if (idAccountGroup) {
    params.push(idAccountGroup);
    conditions.push(`id_account_group = $${params.length}`);
  }
  if (idAccount) {
    params.push(idAccount);
    conditions.push(`id_account = $${params.length}`);
  }
  if (mode === 20) {
    conditions.push(`(agent_phone_mobile IS NOT NULL OR agent_phone_primary IS NOT NULL)`);
  }

  return query<AgentRow>(
    `SELECT id_agent, agent_name_first, agent_name_last, agent_email,
            agent_phone_mobile, agent_phone_primary, id_notification_preference,
            id_account, id_account_group
     FROM mailer.agents
     WHERE ${conditions.join(' AND ')}`,
    params
  );
}

async function getAppUserByToken(token: string): Promise<Record<string, unknown> | null> {
  if (!token) return null;
  const { rows } = await pool.query<Record<string, unknown>>(
    `SELECT id_agent, agent_name, agent_email, reply_to_email, id_account, id_account_group, id_website
     FROM mailer.app_users
     WHERE authentication_token = $1 LIMIT 1`,
    [token]
  );
  return rows[0] ?? null;
}

async function processMessageRecord(msg: MessageQueueRow): Promise<number> {
  const allAgents = await getAgents(msg.id_account_group, msg.id_account, msg.message_via);
  const appUser = msg.authentication_token
    ? await getAppUserByToken(msg.authentication_token)
    : null;

  let filteredAgents: AgentRow[] = [];

  if (msg.id_agents === 'ALL' || msg.id_agents === 'STAFF') {
    filteredAgents = allAgents;
  } else if (msg.id_agents.endsWith('-office')) {
    const [idAccGrp, idAcc] = msg.id_agents.replace('-office', '').split('-');
    filteredAgents = allAgents.filter(
      (a) => String(a.id_account_group) === idAccGrp && String(a.id_account) === idAcc
    );
  } else {
    const agentIds = new Set(msg.id_agents.split(',').map((s) => parseInt(s.trim(), 10)));
    filteredAgents = allAgents.filter((a) => agentIds.has(a.id_agent));
  }

  // Filter by valid phone for SMS mode
  if (msg.message_via === 20) {
    filteredAgents = filteredAgents.filter((a) =>
      formatPhoneE164(a.agent_phone_mobile ?? a.agent_phone_primary) !== null
    );
  }

  let sendCount = 0;

  for (const agent of filteredAgents) {
    const doEmail = agent.id_notification_preference === 1 || agent.id_notification_preference === 3;
    const doSMS   = agent.id_notification_preference === 2 || agent.id_notification_preference === 3;

    if (msg.message_via === 10 && doEmail) {
      const senderName  = appUser ? String(appUser['agent_name'] ?? '') : '';
      const senderEmail = appUser ? String(appUser['agent_email'] ?? '') : '';
      const replyTo     = appUser ? String(appUser['reply_to_email'] ?? senderEmail) : '';

      await enqueueEmail({
        type: 'message',
        to: agent.agent_email,
        from: `${senderName} <${senderEmail}>`,
        replyTo: replyTo || undefined,
        subject: `Message from ${senderName}`,
        body: msg.body,
        bodyText: msg.body.replace(/<[^>]+>/g, ''),
      });
      sendCount++;
    }

    if (msg.message_via === 20 && doSMS) {
      const phone = formatPhoneE164(agent.agent_phone_mobile ?? agent.agent_phone_primary);
      if (phone) {
        const senderName = appUser ? String(appUser['agent_name'] ?? '') : '';
        const smsBody = `[${senderName}] ${msg.body}`;
        await sendSms(phone, smsBody);
        sendCount++;
      }
    }
  }

  return sendCount;
}

export async function processMessageQueue(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<MessageQueueRow>(
      `SELECT id, id_account, id_account_group, id_app_user_context,
              id_agents, message_via, body, authentication_token
       FROM mailer.message_queue
       WHERE status = 0
       ORDER BY created_at
       LIMIT 20
       FOR UPDATE SKIP LOCKED`
    );
    if (rows.length === 0) { await client.query('ROLLBACK'); return; }

    const ids = rows.map((r) => r.id);
    await client.query(
      `UPDATE mailer.message_queue SET status = 2, updated_at = NOW() WHERE id = ANY($1)`,
      [ids]
    );
    await client.query('COMMIT');

    for (const msg of rows) {
      try {
        const count = await processMessageRecord(msg);
        await pool.query(
          `UPDATE mailer.message_queue
           SET status = 1, process_count = $1, updated_at = NOW()
           WHERE id = $2`,
          [count, msg.id]
        );
      } catch (err) {
        log.error({ err, id: msg.id }, 'processMessageRecord error');
        await pool.query(
          `UPDATE mailer.message_queue SET status = -1, updated_at = NOW() WHERE id = $1`,
          [msg.id]
        );
      }
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    log.error({ err }, 'processMessageQueue error');
  } finally {
    client.release();
  }
}
