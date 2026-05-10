/**
 * events-bus (CRM API side) — process-local pub/sub fed by Postgres
 * LISTEN/NOTIFY on the Portfolio database.
 *
 * Why this exists:
 *   When a visitor posts a chat message (or the schema later emits other
 *   events: saved-listing change, etc.) the Portfolio DB fires
 *     NOTIFY portfolio_events <json-payload>
 *   The CRM API opens a *dedicated* connection to the Portfolio DB just
 *   to LISTEN on that channel, then fans events out to connected SSE
 *   subscribers (agent CRM tabs).
 *
 *   This is intentionally a separate connection from the CRM's main pool
 *   (which talks to the velocity DB). Cross-DB pg_notify is not a thing —
 *   notifications are scoped to the database the listener is attached to.
 *
 *   When the CRM and Portfolio APIs eventually move to separate Postgres
 *   instances, swap this LISTEN client for a Redis Pub/Sub or NATS
 *   subscriber. Public surface (`subscribe`, payload shape) stays
 *   identical — only the transport file changes.
 *
 * Reliability:
 *   • Reconnect with exponential backoff on connection error.
 *   • If PORTFOLIO_DATABASE_URL is unset, the bus stays dormant and
 *     the CRM still works — just without real-time agent notifications.
 */
import pg from 'pg';
import { env } from './env.js';

export type PortfolioEvent =
  | {
      type: 'listing_message_created';
      id: string;
      accountId: string;
      agentId: string | null;
      listingId: string;
      authorUserId: string | null;
      authorAgentId: string | null;
      body: string;
      createdAt: string;
      visitorEmail?: string | null;
      visitorName?:  string | null;
    }
  | {
      type: 'presence_changed';
      userId: string;
      accountId: string;
      agentId: string;
      state: 'online' | 'offline';
      currentListingId: string | null;
      visitorEmail: string;
      visitorName: string | null;
    }
  | {
      // Inquiry-form lead capture (Portfolio API → CRM API → SSE).
      // Lets the Dashboard "New Leads" widget light up without a refresh.
      type: 'lead_created';
      leadId: string;
      agentId: string;
      name: string | null;
      email: string | null;
      phone: string | null;
      source: string | null;
      message: string | null;
      listing: string | null;
      receivedAt: string;
    };

type Subscriber = (ev: PortfolioEvent) => void;

const subs = new Set<Subscriber>();
let listener: pg.Client | null = null;
let reconnectMs = 1000;

async function connect(): Promise<void> {
  if (listener) return;
  if (!env.PORTFOLIO_DATABASE_URL) {
    console.warn('[crm events-bus] PORTFOLIO_DATABASE_URL not set; agent realtime disabled');
    return;
  }
  const client = new pg.Client({ connectionString: env.PORTFOLIO_DATABASE_URL });
  client.on('error', (err) => {
    console.error('[crm events-bus] listener error, reconnecting:', err.message);
    listener = null;
    setTimeout(connect, reconnectMs);
    reconnectMs = Math.min(reconnectMs * 2, 30_000);
  });
  client.on('notification', (msg) => {
    if (msg.channel !== 'portfolio_events' || !msg.payload) return;
    try {
      const ev = JSON.parse(msg.payload) as PortfolioEvent;
      for (const s of subs) {
        try { s(ev); } catch (e) { console.warn('[crm events-bus] subscriber threw:', e); }
      }
    } catch (e) {
      console.warn('[crm events-bus] bad payload:', e);
    }
  });
  try {
    await client.connect();
    await client.query('LISTEN portfolio_events');
    listener = client;
    reconnectMs = 1000;
    console.log('[crm events-bus] connected to Portfolio DB, listening on portfolio_events');
  } catch (e) {
    console.error('[crm events-bus] connect failed:', e instanceof Error ? e.message : e);
    setTimeout(connect, reconnectMs);
    reconnectMs = Math.min(reconnectMs * 2, 30_000);
  }
}

export async function startEventsBus(): Promise<void> { await connect(); }

export function subscribe(fn: Subscriber): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

export async function stopEventsBus(): Promise<void> {
  subs.clear();
  if (listener) {
    try { await listener.end(); } catch { /* ignore */ }
    listener = null;
  }
}
