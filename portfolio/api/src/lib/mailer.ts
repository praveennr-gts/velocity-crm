/**
 * Thin SendGrid mailer.
 *
 * Uses the env vars already declared in lib/env.ts: SENDGRID_API_KEY and
 * SENDGRID_FROM_EMAIL. If either is missing we fall back to a dev-mode
 * "send" that logs the email to stdout and returns a fake message id. This
 * keeps local development unblocked when nobody has configured SendGrid.
 *
 * Implementation note: we hit SendGrid's REST API directly via global fetch
 * to avoid adding a heavy SDK dependency. The shape of the v3 mail/send
 * request is small enough that this stays maintainable.
 */
import { env } from './env.js';

export interface MailerRequest {
  to:       string;
  subject:  string;
  html:     string;
  /** Optional plain-text fallback. Auto-derived from HTML when omitted. */
  text?:    string;
  /** Optional reply-to (e.g. the agent's email). */
  replyTo?: string;
}

export interface MailerResult {
  /** Provider message id (or a synthetic "dev-…" id when SendGrid is off). */
  messageId: string;
  /** True if a real provider call went out, false in dev/stub mode. */
  delivered: boolean;
}

function htmlToText(html: string): string {
  // Crude HTML→text: strip tags, collapse whitespace. Email clients show
  // this as the text/plain alternative if rich HTML doesn't render.
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function sendMail(req: MailerRequest): Promise<MailerResult> {
  const key  = env.SENDGRID_API_KEY;
  const from = env.SENDGRID_FROM_EMAIL;

  if (!key || !from) {
    // Dev fallback — log a compact summary and return a fake id. Long-form
    // HTML is truncated so it stays readable in the dev console.
    const snippet = req.html.length > 240 ? req.html.slice(0, 240) + '…' : req.html;
    console.warn('[mailer] SendGrid not configured; dev-mode log:', {
      to: req.to, subject: req.subject, htmlBytes: req.html.length, htmlSnippet: snippet,
    });
    return { messageId: 'dev-' + Date.now().toString(36), delivered: false };
  }

  const body = {
    personalizations: [{ to: [{ email: req.to }] }],
    from: { email: from },
    reply_to: req.replyTo ? { email: req.replyTo } : undefined,
    subject: req.subject,
    content: [
      { type: 'text/plain', value: req.text || htmlToText(req.html) },
      { type: 'text/html',  value: req.html },
    ],
  };

  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error('SendGrid ' + res.status + ': ' + text.slice(0, 240));
  }
  // SendGrid returns a 202 with the message id in the X-Message-Id header.
  const messageId = res.headers.get('x-message-id') || 'sg-' + Date.now().toString(36);
  return { messageId, delivered: true };
}
