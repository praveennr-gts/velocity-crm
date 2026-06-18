import nodemailer from 'nodemailer';
import { queryOne } from '../db.js';
import { childLogger } from '../logger.js';

const log = childLogger('smtp');

interface SmtpConfig {
  id: number;
  legacy_id: number | null;
  host: string;
  port: number;
  secure: boolean;
  user_name: string | null;
  password: string | null;
  from_address: string;
  overridden_from: string | null;
  reply_to: string | null;
  configuration_set: string | null;
  greeting_timeout_ms: number | null;
  socket_timeout_ms: number | null;
}

export interface SendMailOptions {
  to: string;
  from?: string;
  replyTo?: string;
  cc?: string;
  bcc?: string;
  subject: string;
  html: string;
  text: string;
  /** legacy IdSMTPConfig value (0 = system default) */
  smtpConfigId?: number;
}

export interface SendMailResult {
  messageId: string | null;
  error: Error | null;
}

// In-memory cache keyed by legacy_id, invalidated every 5 min
const smtpCache = new Map<number, { cfg: SmtpConfig; transport: nodemailer.Transporter; ts: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

async function resolveConfig(legacyId?: number): Promise<SmtpConfig> {
  // legacyId=0 or undefined → system default
  const where = (legacyId !== undefined && legacyId !== 0)
    ? `WHERE legacy_id = $1`
    : `WHERE is_default = true`;
  const params = (legacyId !== undefined && legacyId !== 0) ? [legacyId] : [];

  const row = await queryOne<SmtpConfig>(
    `SELECT id, legacy_id, host, port, secure, user_name, password,
            from_address, overridden_from, reply_to, configuration_set,
            greeting_timeout_ms, socket_timeout_ms
     FROM mailer.smtp_configs
     ${where}
     LIMIT 1`,
    params
  );

  if (!row) {
    // Fallback: any config marked default
    const fallback = await queryOne<SmtpConfig>(
      `SELECT id, legacy_id, host, port, secure, user_name, password,
              from_address, overridden_from, reply_to, configuration_set,
              greeting_timeout_ms, socket_timeout_ms
       FROM mailer.smtp_configs
       ORDER BY id LIMIT 1`
    );
    if (!fallback) throw new Error(`No SMTP configuration found (requested legacy_id=${legacyId ?? 'default'})`);
    return fallback;
  }
  return row;
}

function buildTransport(cfg: SmtpConfig): nodemailer.Transporter {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user_name && cfg.password
      ? { user: cfg.user_name, pass: cfg.password }
      : undefined,
    greetingTimeout: cfg.greeting_timeout_ms ?? undefined,
    socketTimeout:   cfg.socket_timeout_ms   ?? undefined,
  });
}

async function getTransport(legacyId?: number): Promise<{ transport: nodemailer.Transporter; cfg: SmtpConfig }> {
  const cacheKey = legacyId ?? 0;
  const hit = smtpCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return { transport: hit.transport, cfg: hit.cfg };
  }

  const cfg = await resolveConfig(legacyId);
  const transport = buildTransport(cfg);
  smtpCache.set(cacheKey, { cfg, transport, ts: Date.now() });
  return { transport, cfg };
}

/**
 * Sends an email via the SMTP config for the given legacy IdSMTPConfig
 * (0 or undefined = system default).
 */
export async function sendMail(opts: SendMailOptions): Promise<SendMailResult> {
  try {
    const { transport, cfg } = await getTransport(opts.smtpConfigId);

    // Use overridden_from if set (legacy OverriddenFromEmail), else from_address
    const defaultFrom = cfg.overridden_from || cfg.from_address;

    const info = await transport.sendMail({
      from:    opts.from ?? defaultFrom,
      replyTo: opts.replyTo ?? cfg.reply_to ?? undefined,
      to:      opts.to,
      cc:      opts.cc  || undefined,
      bcc:     opts.bcc || undefined,
      subject: opts.subject,
      html:    opts.html,
      text:    opts.text,
    });

    const raw = typeof info.response === 'string' ? info.response : '';
    const messageId = raw.replace('250 ', '').trim() || info.messageId || null;

    log.debug({ to: opts.to, subject: opts.subject, messageId, legacyId: opts.smtpConfigId }, 'Email sent');
    return { messageId, error: null };
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    log.error({ err: error, to: opts.to, subject: opts.subject }, 'sendMail failed');
    return { messageId: null, error };
  }
}

/** Clears the in-process SMTP transport cache (useful after config updates). */
export function clearSmtpCache(): void {
  smtpCache.clear();
}
