import sgMail from '@sendgrid/mail';
import { config } from '../config.js';
import { childLogger } from '../logger.js';

const log = childLogger('sendgrid');
let initialised = false;

function ensureInit(): void {
  if (initialised) return;
  if (!config.sendgrid.apiKey) {
    throw new Error('SENDGRID_API_KEY is not configured');
  }
  sgMail.setApiKey(config.sendgrid.apiKey);
  initialised = true;
}

export interface SendGridOptions {
  to:       string;
  replyTo?: string;
  subject:  string;
  html:     string;
  text?:    string;
}

export interface SendGridResult {
  sgMessageId: string | null;
  error:       Error | null;
}

export async function sendViaSendGrid(opts: SendGridOptions): Promise<SendGridResult> {
  try {
    ensureInit();

    const [response] = await sgMail.send({
      to:      opts.to,
      from:    { email: config.sendgrid.fromEmail, name: config.sendgrid.fromName },
      replyTo: opts.replyTo,
      subject: opts.subject,
      html:    opts.html,
      text:    opts.text ?? '',
    });

    // SendGrid returns the message ID in the x-message-id response header
    const rawId = response.headers['x-message-id'] as string | undefined ?? null;

    log.debug({ to: opts.to, subject: opts.subject, sgMessageId: rawId }, 'SendGrid email queued');
    return { sgMessageId: rawId, error: null };
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    log.error({ err: error, to: opts.to, subject: opts.subject }, 'sendViaSendGrid failed');
    return { sgMessageId: null, error };
  }
}
