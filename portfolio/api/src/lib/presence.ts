/**
 * presence — in-memory tracking of which visitors are currently active
 * on the website, and what listing (if any) they're viewing.
 *
 * Why in-memory:
 *   Presence is ephemeral by nature — a server restart clearing it is
 *   actually correct (every visitor's connection drops on restart, so
 *   "everyone is offline until they reconnect" matches reality). No
 *   need for a DB or Redis at v1 scale (single Portfolio API instance).
 *
 *   Scaling later: when the API splits across multiple processes,
 *   replace this Map with a Redis hash + TTL. Public API surface
 *   (markOnline, markOffline, setListing, …) stays unchanged.
 *
 * Event flow:
 *   • markOnline(userId, …)        → emit presence_changed{state:'online'}
 *   • markOffline(userId)          → emit presence_changed{state:'offline'}
 *   • setListing(userId, listingId)→ emit presence_changed{state:'online'}
 *                                    (listing change is a transition too)
 *   • Cleanup ticker (every 15s)   → drops entries idle >60s, emits
 *                                    state:'offline' for them.
 *
 * Events are broadcast via the same Postgres NOTIFY channel
 * ('portfolio_events') the listing_messages trigger uses, so:
 *   • Portfolio API SSE handlers see them via the events-bus
 *   • CRM API SSE handlers see them via their own events-bus (which
 *     LISTENs on the same channel from the CRM side)
 *
 * Payload shape (PortfolioEvent.type='presence_changed'):
 *   { type, userId, accountId, agentId,
 *     state: 'online' | 'offline',
 *     currentListingId: string | null,
 *     visitorEmail, visitorName }
 */
import { pool } from '../db/client.js';

interface PresenceEntry {
  userId: string;
  accountId: string;
  agentId: string;
  currentListingId: string | null;
  visitorEmail: string;
  visitorName: string | null;
  lastSeen: number;          // ms since epoch
  online: boolean;
}

const STALE_AFTER_MS = 60_000;
const CLEANUP_EVERY_MS = 15_000;

const presence = new Map<string, PresenceEntry>();

/**
 * Fire a presence_changed event over the pg_notify channel so both
 * Portfolio and CRM API SSE handlers receive it via their events-buses.
 * Best-effort — failures are logged but don't roll back the state change.
 */
async function emit(entry: PresenceEntry, state: 'online' | 'offline'): Promise<void> {
  const payload = {
    type: 'presence_changed',
    userId: entry.userId,
    accountId: entry.accountId,
    agentId: entry.agentId,
    state,
    currentListingId: state === 'online' ? entry.currentListingId : null,
    visitorEmail: entry.visitorEmail,
    visitorName:  entry.visitorName,
  };
  try {
    await pool.query("SELECT pg_notify('portfolio_events', $1::text)", [JSON.stringify(payload)]);
  } catch (err) {
    console.warn('[presence] pg_notify failed:', err instanceof Error ? err.message : err);
  }
}

/**
 * Mark a visitor as online. Emits 'online' on first arrival OR when the
 * currentListingId actually changes (so agents see "Viewing X" updates
 * live as the visitor pages around). Idempotent: redundant calls without
 * changes don't emit.
 */
export async function markOnline(args: {
  userId: string;
  accountId: string;
  agentId: string;
  visitorEmail: string;
  visitorName: string | null;
  currentListingId?: string | null;
}): Promise<void> {
  const existing = presence.get(args.userId);
  const now = Date.now();
  const next: PresenceEntry = {
    userId:           args.userId,
    accountId:        args.accountId,
    agentId:          args.agentId,
    visitorEmail:     args.visitorEmail,
    visitorName:      args.visitorName,
    currentListingId: args.currentListingId ?? null,
    lastSeen:         now,
    online:           true,
  };
  presence.set(args.userId, next);
  // Emit only on real transitions: first time online, or listing changed.
  const isFirstOnline = !existing || !existing.online;
  const listingChanged = !!existing && existing.online &&
    String(existing.currentListingId || '') !== String(next.currentListingId || '');
  if (isFirstOnline || listingChanged) {
    await emit(next, 'online');
  }
}

/**
 * Update only the currentListingId for a visitor (called by POST /presence
 * on each new listing-detail page navigation). If the visitor isn't yet
 * marked online, this is a no-op — the SSE-open hook is the source of
 * truth for online/offline state.
 */
export async function setListing(userId: string, currentListingId: string | null): Promise<void> {
  const existing = presence.get(userId);
  if (!existing || !existing.online) return;
  if (String(existing.currentListingId || '') === String(currentListingId || '')) return;
  existing.currentListingId = currentListingId;
  existing.lastSeen = Date.now();
  await emit(existing, 'online');
}

/** Update lastSeen without changing other fields. Used by SSE heartbeat. */
export function touch(userId: string): void {
  const e = presence.get(userId);
  if (e) e.lastSeen = Date.now();
}

/** Mark offline (called by SSE close hook + cleanup ticker). */
export async function markOffline(userId: string): Promise<void> {
  const e = presence.get(userId);
  if (!e || !e.online) return;
  e.online = false;
  await emit(e, 'offline');
  // Keep the entry briefly so a reconnect within a few seconds emits
  // a sensible online → online transition (rather than online from null).
  setTimeout(() => {
    const cur = presence.get(userId);
    if (cur && !cur.online) presence.delete(userId);
  }, 5_000);
}

/** Periodic sweep: anyone idle >STALE_AFTER_MS gets marked offline. */
function startCleanupTicker(): void {
  setInterval(async () => {
    const now = Date.now();
    for (const [userId, e] of presence) {
      if (e.online && (now - e.lastSeen) > STALE_AFTER_MS) {
        await markOffline(userId);
      }
    }
  }, CLEANUP_EVERY_MS).unref?.();
}
startCleanupTicker();

/** Read-only snapshot for diagnostics / future REST endpoints. */
export function snapshot(): Array<Omit<PresenceEntry, 'online'> & { online: boolean }> {
  return Array.from(presence.values()).map(e => ({ ...e }));
}

/**
 * Currently-online entries, optionally filtered by agentId. Used by the
 * CRM frontend on boot to populate vRealtime BEFORE any new SSE events
 * arrive — without this, refreshing the CRM clears the green dots until
 * each visitor next moves a page.
 */
export function onlineForAgent(agentId: string | null): Array<{
  userId: string;
  accountId: string;
  agentId: string;
  visitorEmail: string;
  visitorName: string | null;
  currentListingId: string | null;
}> {
  const out: Array<any> = [];
  for (const e of presence.values()) {
    if (!e.online) continue;
    if (agentId && e.agentId !== agentId) continue;
    out.push({
      userId:           e.userId,
      accountId:        e.accountId,
      agentId:          e.agentId,
      visitorEmail:     e.visitorEmail,
      visitorName:      e.visitorName,
      currentListingId: e.currentListingId,
    });
  }
  return out;
}
