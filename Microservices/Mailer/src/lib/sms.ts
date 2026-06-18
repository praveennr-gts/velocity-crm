import twilio from 'twilio';
import { config } from '../config.js';
import { childLogger } from '../logger.js';

const log = childLogger('sms');

let _client: ReturnType<typeof twilio> | null = null;

function getClient() {
  if (!_client) {
    if (!config.twilio.accountSid || !config.twilio.authToken) {
      throw new Error('Twilio credentials not configured');
    }
    _client = twilio(config.twilio.accountSid, config.twilio.authToken);
  }
  return _client;
}

export interface SmsResult {
  sid: string | null;
  error: Error | null;
}

/**
 * Sends an SMS via Twilio.
 * Uses the configured Twilio from number.
 */
export async function sendSms(to: string, body: string): Promise<SmsResult> {
  try {
    const client = getClient();
    const message = await client.messages.create({
      from: config.twilio.fromNumber,
      to,
      body,
    });
    log.debug({ to, sid: message.sid }, 'SMS sent');
    return { sid: message.sid, error: null };
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    log.error({ err: error, to }, 'Failed to send SMS');
    return { sid: null, error };
  }
}

/**
 * Shortens a URL if a shortener endpoint is configured, otherwise returns the original URL.
 */
export async function shortenUrl(longUrl: string): Promise<string> {
  const endpoint = config.urlShortener;
  if (!endpoint) return longUrl;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ longUrl }),
    });
    if (!res.ok) return longUrl;
    const data = await res.json() as { shortUrl?: string };
    return data.shortUrl ?? longUrl;
  } catch {
    return longUrl;
  }
}
