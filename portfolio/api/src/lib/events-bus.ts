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
      // Emitted by the NOTIFY trigger in migration 0003 on every INSERT
      // into portfolio.messages. Fields match the trigger JSON payload.
      type:         'new_message';
      messageId:    number;
      idClient:     number;
      idWebsite:    number;
      idUser:       number;
      idSavedEntry: number | null;
      senderType:   'visitor' | 'agent';
      senderId:     string;
      body:         string;
      createdAt:    string;
    }
  | {
      type:             'presence_changed';
      userId:           string;
      accountId:        string;    // idUser as string (account proxy in new schema)
      agentId:          string;
      state:            'online' | 'offline';
      currentListingId: string | null;
      visitorEmail:     string;
      visitorName:      string | null;
    }
  | {
      // Fired by /lead-inquiry after CRM bridge creates a leads row.
      type:       'lead_created';
      leadId:     string;
      agentId:    string;
      name:       string | null;
      email:      string | null;
      phone:      string | null;
      source:     string | null;
      message:    string | null;
      listing:    string | null;
      receivedAt: string;
    };

type Subscriber = (ev: PortfolioEvent) => void;

const subs = new Set<Subscriber>();
let listener: pg.Client | null = null;
let reconnectMs = 1000;

async function connect(): Promise<void> {
  if (listener) return;
  const url = process.env.AFFINITY_DATABASE_URL;
  if (!url) {
    console.error('[events-bus] AFFINITY_DATABASE_URL not set; events disabled');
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

/**
 * Publish an event onto the portfolio_events channel from app code
 * (vs. via a Postgres trigger). Used for events whose source row lives
 * in another database — most notably `lead_created`, where the canonical
 * row is in the CRM database but the agent SSE pipeline runs through
 * the Portfolio events-bus.
 *
 * This opens a short-lived connection per call. The pattern is fine
 * for low-volume events (leads come in rarely). For high-volume
 * channels we'd reuse a pool — but we're nowhere near that.
 */
export async function publishEvent(ev: PortfolioEvent): Promise<void> {
  const url = process.env.AFFINITY_DATABASE_URL;
  if (!url) {
    console.warn('[events-bus] publishEvent: AFFINITY_DATABASE_URL not set; dropping event');
    return;
  }
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    // pg_notify accepts text, max 8KB. Our event payloads are tiny.
    await client.query('SELECT pg_notify($1, $2)', ['portfolio_events', JSON.stringify(ev)]);
  } catch (e) {
    console.warn('[events-bus] publishEvent failed:', e instanceof Error ? e.message : e);
  } finally {
    try { await client.end(); } catch { /* ignore */ }
  }
}

/** For tests / shutdown. */
export async function stopEventsBus(): Promise<void> {
  subs.clear();
  if (listener) {
    try { await listener.end(); } catch { /* ignore */ }
    listener = null;
  }
}
