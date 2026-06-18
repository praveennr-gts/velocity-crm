/**
 * Follow-Up Notification Job
 *
 * Replaces processFollowUpManager.js.
 * Queries the CRM API for agents with stale contacts (no activity within
 * a threshold) and sends follow-up notification emails.
 *
 * Follow-up types: Daily, Weekly, Monthly — determined by job configuration.
 */
import { query } from '../db.js';
import { enqueueNotification, NotificationType } from '../queues/notificationQueue.js';
import { childLogger } from '../logger.js';
import { config } from '../config.js';

const log = childLogger('jobs:followUp');

interface FollowUpJob {
  id: number;
  id_website: number;
  id_account: number;
  id_account_group: number;
  type: 'Daily' | 'Weekly' | 'Monthly';
  threshold_days: number;
  account_hierarchy: string | null;
}

interface AgentFollowUp {
  id_agent: number;
  agent_email: string;
  agent_name: string;
  id_account: number;
  id_account_group: number;
  contact_count: number;
}

async function getFollowUpJobs(): Promise<FollowUpJob[]> {
  return query<FollowUpJob>(
    `SELECT id, id_website, id_account, id_account_group, type, threshold_days, account_hierarchy
     FROM mailer.follow_up_jobs
     WHERE is_active = true`
  );
}

async function getAgentsWithStaleContacts(job: FollowUpJob): Promise<AgentFollowUp[]> {
  if (!config.crm.internalToken || !config.crm.apiUrl) {
    log.warn({ jobId: job.id }, 'CRM API not configured — skipping follow-up agent fetch');
    return [];
  }

  try {
    const params = new URLSearchParams({
      idWebsite:        String(job.id_website),
      thresholdDays:    String(job.threshold_days),
      type:             job.type,
      accountHierarchy: job.account_hierarchy ?? '',
    });

    const res = await fetch(`${config.crm.apiUrl}/internal/follow-up-agents?${params}`, {
      headers: { Authorization: `Bearer ${config.crm.internalToken}` },
    });

    if (!res.ok) {
      log.error({ status: res.status, jobId: job.id }, 'CRM API follow-up agent fetch failed');
      return [];
    }

    return await res.json() as AgentFollowUp[];
  } catch (err) {
    log.error({ err, jobId: job.id }, 'getAgentsWithStaleContacts error');
    return [];
  }
}

export async function processFollowUpNotifications(): Promise<void> {
  let jobs: FollowUpJob[];
  try {
    jobs = await getFollowUpJobs();
  } catch (err) {
    log.error({ err }, 'getFollowUpJobs error — table may not exist yet');
    return;
  }

  for (const job of jobs) {
    const agents = await getAgentsWithStaleContacts(job);
    if (agents.length === 0) continue;

    for (const agent of agents) {
      try {
        await enqueueNotification({
          idNotificationType: 15, // RequestForLeadUpdate
          idAccount:          agent.id_account,
          idAccountGroup:     agent.id_account_group,
          idAgent:            agent.id_agent,
          agentEmail:         agent.agent_email,
          agentName:          agent.agent_name,
          notificationData: {
            contact_count: agent.contact_count,
            threshold_days: job.threshold_days,
            follow_up_type: job.type,
          },
        });
      } catch (err) {
        log.error({ err, idAgent: agent.id_agent, jobId: job.id }, 'enqueueNotification error');
      }
    }

    log.info({ jobId: job.id, type: job.type, agentCount: agents.length }, 'Follow-up notifications enqueued');
  }
}
