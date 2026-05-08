/**
 * events-bus — process-local pub/sub fed by Postgres LISTEN/NOTIFY.
 *
 * Why this exists:
 *   The Portfolio + CRM APIs need to push real-time events to connected
 *   SSE clients (chat panels, contact lists) when something interesting
 *   happens — a visitor posts a message, an agent suggests a listing, etc.
 *
 *   This module is the "fan-in" half of that flow. It holds a dedicated
 *   long-lived Postgres client subscribed via `LISTEN portfolio_events`.
 *   Whenever a NOTIFY arrives, it parses the JSON payload and dispatches
 *   to in-process subscribers (the per-request SSE handlers register here).
 *
 *   The "fan-out" half — accepting an HTTP connection, scoping events to
 *   the actor, writing the SSE frames — lives in routes/events.ts.
 *
 * Scaling note:
 *   This works for any number of API processes pointed at the same
 *   Postgres. When the system splits across multiple instances and
 *   you want to avoid per-instance LISTEN connections, swap this file
 *   for a Redis Pub/Sub or NATS client. The exported `eventsBus.subscribe`
 *   API stays unchanged so route handlers don't move.
 *
 * Reliability note:
 *   We auto-reconnect on listener-client error (with backoff). Subscribers
 *   may briefly miss events during a reconnect; SSE clients re-fetch their
 *   thread on reconnect anyway, so the gap is closed by the application.
 */
import pg from 'pg';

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
    };

type Subscriber = (ev: PortfolioEvent) => void;

const subs = new Set<Subscriber>();
let listener: pg.Client | null = null;
let reconnectMs = 1000;

async function connect(): Promise<void> {
  if (listener) return;
  const url = process.env.PORTFOLIO_DATABASE_URL;
  if (!url) {
    console.error('[events-bus] PORTFOLIO_DATABASE_URL not set; events disabled');
    return;
  }
  const client = new pg.Client({ connectionString: url });
  client.on('error', (err) => {
    console.error('[events-bus] listener error, reconnecting:', err.message);
    listener = null;
    setTimeout(connect, reconnectMs);
    reconnectMs = Math.min(reconnectMs * 2, 30_000);
  });
  client.on('notification', (msg) => {
    if (msg.channel !== 'portfolio_events' || !msg.payload) return;
    try {
      const ev = JSON.parse(msg.payload) as PortfolioEvent;
      // Dispatch synchronously; subscribers are responsible for not blocking.
      for (const s of subs) {
        try { s(ev); } catch (e) { console.warn('[events-bus] subscriber threw:', e); }
      }
    } catch (e) {
      console.warn('[events-bus] bad payload:', e);
    }
  });
  try {
    await client.connect();
    await client.query('LISTEN portfolio_events');
    listener = client;
    reconnectMs = 1000;
    console.log('[events-bus] connected, listening on portfolio_events');
  } catch (e) {
    console.error('[events-bus] connect failed:', e instanceof Error ? e.message : e);
    setTimeout(connect, reconnectMs);
    reconnectMs = Math.min(reconnectMs * 2, 30_000);
  }
}

/** Start the listener at boot. Idempotent. */
export async function startEventsBus(): Promise<void> {
  await connect();
}

/** Subscribe an in-process handler. Returns an unsubscribe function. */
export function subscribe(fn: Subscriber): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

/** For tests / shutdown. */
export async function stopEventsBus(): Promise<void> {
  subs.clear();
  if (listener) {
    try { await listener.end(); } catch { /* ignore */ }
    listener = null;
  }
}
