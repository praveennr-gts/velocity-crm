/**
 * SMS webhook routes (Twilio inbound SMS).
 *
 * POST /sms/incoming                    — generic inbound SMS reply
 * POST /sms/incoming/lead-reply         — SMS reply from a lead
 * POST /sms/incoming/acknowledge-lead-routing — agent acknowledges lead via SMS
 */
import { Router, Request, Response } from 'express';
import {
  processSmsLeadReply,
  processSmsReply,
  processSmsAcknowledgeLeadRouting,
} from '../queues/smsQueue.js';
import { childLogger } from '../logger.js';

const log = childLogger('routes:sms');
export const smsRouter = Router();

smsRouter.post('/incoming', async (req: Request, res: Response) => {
  const { MessageSid, AccountSid, MessagingServiceSid, From, To, Body } = req.body as Record<string, string>;

  log.info({ from: From, sid: MessageSid }, 'Inbound SMS received');

  const ok = await processSmsReply({
    messageSid: MessageSid,
    accountSid: AccountSid,
    messageServiceSid: MessagingServiceSid ?? null,
    from: From,
    to: To,
    body: Body,
  });

  res.status(ok ? 200 : 500).json({ status: ok });
});

smsRouter.post('/incoming/lead-reply', async (req: Request, res: Response) => {
  const { MessageSid, AccountSid, MessagingServiceSid, From, To, Body, IdAccount, IdAccountGroup } =
    req.body as Record<string, string>;

  log.info({ from: From, sid: MessageSid }, 'SMS lead reply received');

  const ok = await processSmsLeadReply({
    messageSid: MessageSid,
    accountSid: AccountSid,
    messagingServiceSid: MessagingServiceSid ?? null,
    from: From,
    to: To,
    body: Body,
    idAccount: parseInt(IdAccount ?? '0', 10),
    idAccountGroup: parseInt(IdAccountGroup ?? '0', 10),
  });

  res.status(ok ? 200 : 500).json({ status: ok });
});

smsRouter.post('/incoming/acknowledge-lead-routing', async (req: Request, res: Response) => {
  const { MessageSid, AccountSid, MessageServiceSid, From, To, Body } =
    req.body as Record<string, string>;

  log.info({ from: From, sid: MessageSid }, 'SMS acknowledge lead routing received');

  const result = await processSmsAcknowledgeLeadRouting({
    messageSid: MessageSid,
    accountSid: AccountSid,
    messageServiceSid: MessageServiceSid ?? null,
    from: From,
    to: To,
    body: Body,
  });

  res.status(200).json(result);
});
