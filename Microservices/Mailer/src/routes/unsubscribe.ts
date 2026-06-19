/**
 * Unsubscribe routes.
 *
 * GET  /unsubscribe/:verificationCode          — show confirm/cancel page
 * POST /unsubscribe/:verificationCode          — process unsubscription
 */
import { Router, Request, Response } from 'express';
import * as fs from 'fs/promises';
import * as path from 'path';
import Mustache from 'mustache';
import { pool, queryOne } from '../db.js';
import { childLogger } from '../logger.js';

const log = childLogger('routes:unsubscribe');
export const unsubscribeRouter = Router();

interface AgentUnsubscribeInfo {
  id_agent: number;
  agent_name: string;
  agent_email: string;
  contact_email: string | null;
}

async function getUnsubscribeInfo(verificationCode: string): Promise<AgentUnsubscribeInfo | null> {
  return queryOne<AgentUnsubscribeInfo>(
    `SELECT ce.id_agent, a.agent_name, a.agent_email, ce.contact_email
     FROM mailer.campaign_emails ce
     JOIN mailer.agents a ON a.id_agent = ce.id_agent
     WHERE ce.validation_guid = $1::uuid
     LIMIT 1`,
    [verificationCode]
  );
}

async function loadTemplate(): Promise<string> {
  const tplPath = path.join(__dirname, '../../assets/templates/subscription.html');
  try {
    return await fs.readFile(tplPath, 'utf-8');
  } catch {
    return `<html><body>
      {{#confirm}}
        <p>Do you want to unsubscribe {{agent_name}}?</p>
        <form method="POST">
          <button name="unsubscribeConfirmed" value="yes">Unsubscribe</button>
          <button name="unsubscribeConfirmed" value="no">Cancel</button>
        </form>
      {{/confirm}}
      {{#unsubscribe}}
        {{#unsubscribed_status}}
          <p>You have been unsubscribed.</p>
        {{/unsubscribed_status}}
        {{^unsubscribed_status}}
          <p>Unsubscribe cancelled.</p>
        {{/unsubscribed_status}}
      {{/unsubscribe}}
    </body></html>`;
  }
}

unsubscribeRouter.get('/:verificationCode', async (req: Request, res: Response) => {
  const { verificationCode } = req.params as { verificationCode: string };
  const { unsubscribeFrom } = req.query as { unsubscribeFrom?: string };

  const agentInfo = await getUnsubscribeInfo(verificationCode);
  if (!agentInfo) {
    return res.status(404).send('Invalid unsubscribe link');
  }

  const isNotification = verificationCode.toLowerCase().endsWith('-notification');
  const tpl = await loadTemplate();

  const html = Mustache.render(tpl, {
    ...agentInfo,
    verificationCode,
    agent_unsubscribe_from_notification: isNotification,
    confirm: true,
  });

  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

unsubscribeRouter.post('/:verificationCode', async (req: Request, res: Response) => {
  const { verificationCode } = req.params as { verificationCode: string };
  const { unsubscribeConfirmed, unsubscribeFrom } = req.body as Record<string, string>;

  const agentInfo = await getUnsubscribeInfo(verificationCode);
  if (!agentInfo) {
    return res.status(404).send('Invalid unsubscribe link');
  }

  const isNotification = verificationCode.toLowerCase().endsWith('-notification');
  const tpl = await loadTemplate();

  if (!unsubscribeConfirmed) {
    const html = Mustache.render(tpl, {
      ...agentInfo,
      verificationCode,
      agent_unsubscribe_from_notification: isNotification,
      confirm: true,
    });
    return res.setHeader('Content-Type', 'text/html').send(html);
  }

  if (unsubscribeConfirmed === 'yes') {
    try {
      // 'company' unsubscribe removes idAgent (unsubscribes from all agents)
      const idAgentForUnsub = unsubscribeFrom === 'company' ? null : String(agentInfo.id_agent);

      await pool.query(
        `INSERT INTO mailer.email_unsubscribes
           (validation_guid, contact_email, id_agent, unsubscribed_from)
         VALUES ($1::uuid, $2, $3, $4)
         ON CONFLICT (contact_email, id_agent) WHERE contact_email IS NOT NULL DO NOTHING`,
        [
          verificationCode,
          agentInfo.contact_email,
          idAgentForUnsub,
          unsubscribeFrom ?? 'agent',
        ]
      );

      const html = Mustache.render(tpl, {
        ...agentInfo,
        unsubscribe: {
          unsubscribed_status: { agent_unsubscribe_from_notification: isNotification },
        },
      });
      return res.setHeader('Content-Type', 'text/html').send(html);
    } catch (err) {
      log.error({ err, verificationCode }, 'Unsubscribe error');
      return res.status(500).send('Error processing unsubscribe request');
    }
  }

  // Cancelled
  const html = Mustache.render(tpl, {
    ...agentInfo,
    unsubscribe: { unsubscribed_status: false },
  });
  res.setHeader('Content-Type', 'text/html').send(html);
});
