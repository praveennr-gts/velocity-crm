"use client";
// Global sync-status pill (bottom-right). Listens for the provider-sync
// lifecycle events emitted by lib/crm/contactSync + lib/crm/providerSync and
// AGGREGATES across sources (contacts / calendar / email): while any source is
// running it shows "Syncing Contacts, Calendar & Email…"; once they all finish
// it shows one combined result — on ANY page, regardless of what triggered the
// sync (on-connect, restore, or the Sync view's refresh). Mounted once,
// app-wide, by ProviderProvider. Outlook-style "updating" affordance.
import { useEffect, useRef, useState } from 'react';
import { CONTACT_SYNC_EVENT, type SyncSource } from '@/lib/crm/contactSync';
import { useAuth } from '@/store/crm-auth';

type Detail = {
  phase: 'start' | 'done' | 'error';
  source?: SyncSource;
  // background (periodic) syncs are quiet: no spinner, and a result toast only
  // when something actually changed or errored — never "Everything Up to Date".
  quiet?: boolean;
  // contacts
  linked?: number; pushed?: number; pulledEdits?: number; pushedEdits?: number; providerRemoved?: number; scopeBlocked?: boolean; pushAuthFailed?: boolean; truncated?: boolean;
  // calendar
  imported?: number; updated?: number;
  // email
  newCount?: number;
};
// A finished sync renders either a plain message (e.g. "Everything Up to
// Date") or, when counts exist, a "Synced" lead-in followed by per-source
// segments: <icon> <count> <label>, divided by a thin rule.
type SegIcon = 'user' | 'calendar' | 'mail';
// `deleted` (contacts only) co-locates a provider-side delete count INSIDE the
// contacts segment in amber, so it's unmistakably about contacts — e.g.
// "5 Contacts · 1 Deleted in Google" (or just "1 Contact Deleted in Google"
// when nothing else changed). Contact sync is Gmail-only, so the provider is
// always Google today.
type Seg = { icon: SegIcon; n: number; label: string; deleted?: number };
type View = { kind: 'syncing' | 'done' | 'warn' | 'error'; msg?: string; lead?: string; segments?: Seg[]; note?: string };

const LABELS: Record<SyncSource, string> = { contacts: 'Contacts', calendar: 'Calendar', email: 'Email' };
// Match the product's Contacts-menu order: Contacts → Inbox (email) → Calendar.
const ORDER: SyncSource[] = ['contacts', 'email', 'calendar'];

// Gold accent for the per-item icons — deliberately a different tone from the
// amber warning state (#f59e0b) so a success toast never reads as a warning.
const GOLD = '#e8b84b';

// Product icons rendered in gold: contacts uses the filled TabUser (the solid,
// closed-bottom user), calendar + mail use the product's outline Calendar/Mail.
function GoldIcon({ icon }: { icon: SegIcon }) {
  const common = { fill: 'none', stroke: GOLD, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (icon === 'user') return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill={GOLD} aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
    </svg>
  );
  if (icon === 'calendar') return (
    <svg width={14} height={14} viewBox="0 0 24 24" {...common} aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" {...common} aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect x="2" y="4" width="20" height="16" rx="2" /><polyline points="22,6 12,13 2,6" />
    </svg>
  );
}

// Drawn "!" with a clear gap between stem and dot — at 10px the font glyph
// merged into something that read like a lowercase "l".
function ExclaIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="7.2" y="3.6" width="1.6" height="5" rx="0.8" fill="#fff" /><circle cx="8" cy="11.4" r="1.1" fill="#fff" />
    </svg>
  );
}

// Gold sync glyph (the product Sync icon) shown while syncing — gold ties it to
// the sync/connected identity and the gold per-item result icons.
function SyncGlyph() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21.5 2v6h-6" /><path d="M2.5 22v-6h6" /><path d="M2 11.5a10 10 0 0118.8-4.3L21.5 8" /><path d="M22 12.5a10 10 0 01-18.8 4.2L2.5 16" />
    </svg>
  );
}

// Three purple "working" dots — same motion as the Social Media loader
// (vBusyDot keyframe). Purple is the toast accent (matches the result badge).
function Dots() {
  const base = { width: 6, height: 6, borderRadius: '50%', background: '#5a52e0', display: 'inline-block', animation: 'vBusyDot 1.2s ease-in-out infinite' } as const;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginLeft: 1 }} aria-hidden="true">
      <span style={base} />
      <span style={{ ...base, animationDelay: '.16s' }} />
      <span style={{ ...base, animationDelay: '.32s' }} />
    </span>
  );
}

// "Contacts" · "Contacts & Calendar" · "Contacts, Calendar & Email"
function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts[0] || '';
  return parts.slice(0, -1).join(', ') + ' & ' + parts[parts.length - 1];
}

// `justConnected` is the provider's avatar-spin window (SPIN_MS) right after a
// connect / login / refresh. Passed as a prop (not via useProvider) to avoid a
// circular import with the provider store that mounts this component.
export default function SyncStatusToast({ justConnected = false }: { justConnected?: boolean }) {
  const user = useAuth((s) => s.user);
  const [view, setView] = useState<View | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startAt = useRef(0);
  // Which sources are mid-sync, and the result detail of each that has finished.
  // Refs (not state) because events fire imperatively and we only render the
  // derived `view`.
  const active = useRef<Set<SyncSource>>(new Set());
  const results = useRef<Partial<Record<SyncSource, Detail>>>({});
  // The first sync of a session is the on-connect / on-refresh "initial load" —
  // hold it noticeably longer so the user actually registers "we just synced".
  // Subsequent syncs (manual refresh, auto-pull) are briefer. Reset on logout.
  const firstBatch = useRef(true);
  // Whether the current batch is a quiet background poll (vs a loud on-connect/
  // login/manual sync). Any loud source in the batch makes the whole batch loud.
  const batchQuiet = useRef(false);

  // Cached syncs finish in a few ms, so "Syncing…" → result was too fast to
  // read. Hold the syncing state for a minimum, then show the result long
  // enough to read. Title Case throughout.
  const MIN_SYNCING_MS = 900;
  const RESULT_MS = 5000;
  const ERROR_MS = 6000;
  // Initial-load durations — the first toast after login/refresh lingers.
  const INITIAL_MIN_SYNCING_MS = 1400;
  const INITIAL_RESULT_MS = 7000;

  // Clear everything on logout so a stale result toast never bleeds onto the
  // login screen, and the next login's first sync is treated as "initial".
  useEffect(() => {
    if (user) return;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    active.current.clear();
    results.current = {};
    firstBatch.current = true;
    setView(null);
  }, [user]);

  useEffect(() => {
    const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
    const syncingMsg = () => {
      const labels = ORDER.filter((s) => active.current.has(s)).map((s) => LABELS[s]);
      return `Syncing ${joinAnd(labels)}…`;
    };
    const onSync = (e: Event) => {
      const d = ((e as CustomEvent<Detail>).detail || {}) as Detail;
      const src = (d.source || 'contacts') as SyncSource;
      if (d.phase === 'start') {
        // First source of a new batch → reset accumulators + the min-duration clock.
        if (active.current.size === 0) { startAt.current = Date.now(); results.current = {}; batchQuiet.current = !!d.quiet; }
        else if (!d.quiet) batchQuiet.current = false; // any loud source → loud batch
        active.current.add(src);
        // Quiet background polls show no spinner and must not disturb a toast
        // that may currently be on screen.
        if (!batchQuiet.current) { clear(); setView({ kind: 'syncing', msg: syncingMsg() }); }
        return;
      }
      // done | error for one source
      results.current[src] = d;
      active.current.delete(src);
      if (active.current.size > 0) {
        // Others still running — keep the spinner, narrowed to what's left.
        if (!batchQuiet.current) { clear(); setView({ kind: 'syncing', msg: syncingMsg() }); }
        return;
      }
      // Batch complete → compose ONE combined result from every source's detail.
      const r = results.current;
      const sources = Object.keys(r) as SyncSource[];
      const c = r.contacts, cal = r.calendar, em = r.email;
      const allErrored = sources.length > 0 && sources.every((s) => r[s]?.phase === 'error');
      let result: View;
      if (c?.scopeBlocked) {
        result = { kind: 'warn', msg: 'Google Sync Needs Contacts Access' };
      } else if (c?.pushAuthFailed) {
        // Contacts pulled fine but the CRM→provider push failed auth — the
        // contacts are safe in the CRM but didn't reach the provider. Surface it
        // loudly rather than the old silent failure.
        result = { kind: 'warn', msg: "Contacts Couldn't Reach Google — Reconnect" };
      } else if (allErrored) {
        result = { kind: 'error', msg: 'Sync Failed — Try Reconnecting' };
      } else {
        // A contact "counts" toward the toast whether it was newly linked/created
        // (moved) OR an existing link had field edits reconciled (cEdits) — both
        // are real sync activity, so both get the icon+count segment. Folding them
        // means an edits-only sync no longer falls back to a countless plain
        // "Contacts Updated" string (it now reads "Synced N Contacts" like the rest).
        const moved = (c?.pushed || 0) + (c?.linked || 0);
        const cEdits = (c?.pulledEdits || 0) + (c?.pushedEdits || 0);
        const contactsTouched = moved + cEdits;
        const cDeleted = c?.providerRemoved || 0;
        const events = (cal?.imported || 0) + (cal?.updated || 0);
        const newMail = em?.newCount || 0;
        const segs: Seg[] = [];
        // Contacts segment shows whenever something synced OR a provider-side
        // delete was detected; the delete count rides INSIDE it (amber) so the
        // source is unambiguous.
        if (contactsTouched > 0 || cDeleted > 0) segs.push({ icon: 'user', n: contactsTouched, label: `Contact${contactsTouched !== 1 ? 's' : ''}`, deleted: cDeleted });
        if (newMail > 0) segs.push({ icon: 'mail', n: newMail, label: `Email${newMail !== 1 ? 's' : ''}` });
        if (events > 0) segs.push({ icon: 'calendar', n: events, label: `Event${events !== 1 ? 's' : ''}` });
        if (segs.length) result = { kind: 'done', lead: 'Synced', segments: segs };
        else result = { kind: 'done', msg: 'Everything Up to Date' };
        // Amber notes alongside the wins, so non-fatal issues aren't silent:
        //  • PARTIAL failure — some sources errored while others succeeded.
        //  • TRUNCATED — the contact pull hit the page cap; more sync next pass.
        const notes: string[] = [];
        const errored = sources.filter((s) => r[s]?.phase === 'error');
        if (errored.length) notes.push(`${joinAnd(errored.map((s) => LABELS[s]))} Didn't Sync`);
        if (c?.truncated) notes.push('More Contacts Sync Next Pass');
        if (notes.length) result.note = notes.join(' · ');
      }
      // Quiet background poll: only surface a result if something actually
      // changed or errored — never the "Everything Up to Date" no-op — and show
      // it immediately (we never displayed a spinner to honour a minimum for).
      if (batchQuiet.current) {
        const nothingHappened = result.kind === 'done' && !result.segments && !result.note && result.msg === 'Everything Up to Date';
        if (nothingHappened) return; // stay silent; leave any current toast alone
        clear();
        setView(result);
        timer.current = setTimeout(() => setView(null), result.kind === 'error' ? ERROR_MS : RESULT_MS);
        return;
      }
      // Loud sync (on-connect / login / manual). The initial one lingers longer.
      const isInitial = firstBatch.current;
      firstBatch.current = false;
      const minSync = isInitial ? INITIAL_MIN_SYNCING_MS : MIN_SYNCING_MS;
      const resultMs = result.kind === 'error' ? ERROR_MS : (isInitial ? INITIAL_RESULT_MS : RESULT_MS);
      // Ensure the syncing state was visible for at least the minimum first.
      clear();
      const wait = Math.max(0, minSync - (Date.now() - startAt.current));
      timer.current = setTimeout(() => {
        setView(result);
        timer.current = setTimeout(() => setView(null), resultMs);
      }, wait);
    };
    window.addEventListener(CONTACT_SYNC_EVENT, onSync);
    return () => { window.removeEventListener(CONTACT_SYNC_EVENT, onSync); clear(); };
  }, []);

  // Never render unless logged in — keeps the pill off the login screen even
  // though the listener stays mounted app-wide (so it catches the on-connect
  // sync the moment the user lands back in the app).
  //
  // Also suppress the pill WHILE the avatar is spinning (justConnected). On a
  // connect/login/refresh the avatar spins for SPIN_MS to signal "syncing"; the
  // pill must not overlap it. The listener/state machine keeps running underneath
  // (timers, accumulators) — we just don't paint. When the spin ends this
  // re-renders and shows whatever the sync is at (still syncing, or its result).
  if (!view || !user || justConnected) return null;
  const accent = view.kind === 'error' ? '#ef4444' : view.kind === 'warn' ? '#f59e0b' : '#5a52e0';
  return (
    // Outer wrapper is center-anchored near the bottom-right (its center pinned
    // ~210px from the right edge via translateX(-50%)), so the pill grows evenly
    // both directions as content changes — no single edge "jumps". The inner
    // pill keeps the translateY enter animation (separate transform).
    <div style={{ position: 'fixed', left: 'calc(100% - 210px)', bottom: 20, transform: 'translateX(-50%)', zIndex: 6000 }}>
    <div
      role="status"
      aria-live="polite"
      style={{
        display: 'flex', alignItems: 'center', gap: 9,
        background: '#0f1720', color: '#e2e8f0', borderRadius: 10, padding: '10px 14px',
        boxShadow: '0 8px 30px rgba(0,0,0,.35)', fontSize: 12.5, fontWeight: 500,
        fontFamily: "'Open Sans',sans-serif", maxWidth: 540, whiteSpace: 'nowrap', animation: 'velSyncToastIn .25s ease',
      }}
    >
      {/* Fixed 16px icon slot — the gold sync glyph and the result badge sit in
          the same box, so swapping them never nudges the text sideways. */}
      <span style={{ width: 16, height: 16, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {view.kind === 'syncing'
          ? <SyncGlyph />
          : <span style={{ width: 16, height: 16, borderRadius: '50%', background: accent, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{view.kind === 'done' ? <span style={{ fontSize: 10, fontWeight: 800 }}>✓</span> : <ExclaIcon />}</span>}
      </span>
      {view.kind === 'syncing'
        ? <><span>Syncing</span><Dots /></>
        : (
          <>
            {view.segments
              ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                  {view.lead && <span>{view.lead}</span>}
                  {view.segments.map((s, i) => (
                    <span key={s.icon} style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                      {i > 0 && <span style={{ color: '#56657a', fontWeight: 400 }}>|</span>}
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <GoldIcon icon={s.icon} />
                        {s.n > 0 && (<>
                          <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{s.n}</span>
                          <span style={{ fontWeight: 400, color: '#b6c2d2' }}>{s.label}</span>
                        </>)}
                        {/* Provider-side deletes (contacts) ride inside this segment in
                            amber so the source is unambiguous. With a synced count it
                            reads "5 Contacts · 1 Deleted in Google"; delete-only it reads
                            "1 Contact Deleted in Google". */}
                        {s.deleted ? (<>
                          {s.n > 0 && <span style={{ color: '#56657a', fontWeight: 400 }}>·</span>}
                          <span style={{ fontWeight: 600, color: '#f59e0b' }}>{s.deleted}</span>
                          <span style={{ fontWeight: 400, color: '#f0b357' }}>{s.n > 0 ? 'Deleted in Google' : `${s.deleted !== 1 ? 'Contacts' : 'Contact'} Deleted in Google`}</span>
                        </>) : null}
                      </span>
                    </span>
                  ))}
                </span>
              )
              : <span>{view.msg}</span>}
            {/* Amber partial-failure note — names the source(s) that didn't sync
                while others succeeded, so a partial failure is never silent. */}
            {view.note && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#f59e0b', fontWeight: 500 }}>
                <span style={{ color: '#56657a', fontWeight: 400 }}>|</span>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f59e0b', display: 'inline-block', flexShrink: 0 }} />
                {view.note}
              </span>
            )}
          </>
        )}
    </div>
    </div>
  );
}
