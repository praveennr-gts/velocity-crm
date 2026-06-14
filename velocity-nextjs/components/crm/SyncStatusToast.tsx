"use client";
// Global sync-status pill (bottom-right). Listens for the contact-sync
// lifecycle events emitted by lib/crm/contactSync and shows "Syncing contacts…"
// while a sync runs, then a brief result — on ANY page, regardless of what
// triggered the sync (on-connect, restore, or the Sync view's refresh). Mounted
// once, app-wide, by ProviderProvider. Outlook-style "updating" affordance.
import { useEffect, useRef, useState } from 'react';
import { CONTACT_SYNC_EVENT } from '@/lib/crm/contactSync';

type Detail = { phase: 'start' | 'done' | 'error'; linked?: number; pushed?: number; pulledEdits?: number; scopeBlocked?: boolean };
type View = { kind: 'syncing' | 'done' | 'warn' | 'error'; msg: string };

export default function SyncStatusToast() {
  const [view, setView] = useState<View | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startAt = useRef(0);

  // Cached syncs finish in a few ms, so "Syncing…" → result was too fast to
  // read. Hold "Syncing Contacts…" for a minimum, then show the result long
  // enough to read. Title Case throughout.
  const MIN_SYNCING_MS = 900;
  const RESULT_MS = 3500;
  const ERROR_MS = 5000;

  useEffect(() => {
    const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
    const onSync = (e: Event) => {
      const d = ((e as CustomEvent<Detail>).detail || {}) as Detail;
      clear();
      if (d.phase === 'start') {
        startAt.current = Date.now();
        setView({ kind: 'syncing', msg: 'Syncing Contacts…' });
        return;
      }
      let result: View;
      if (d.phase === 'error') {
        result = { kind: 'error', msg: 'Sync Failed — Try Reconnecting' };
      } else {
        const moved = (d.pushed || 0) + (d.linked || 0);
        if (d.scopeBlocked) result = { kind: 'warn', msg: 'Google Sync Needs Contacts Access' };
        else if (moved > 0) result = { kind: 'done', msg: `Synced ${moved} Contact${moved !== 1 ? 's' : ''} to Google` };
        else if ((d.pulledEdits || 0) > 0) result = { kind: 'done', msg: 'Contacts Updated' };
        else result = { kind: 'done', msg: 'Contacts Up to Date' };
      }
      // Ensure "Syncing…" was visible for at least MIN_SYNCING_MS before the result.
      const wait = Math.max(0, MIN_SYNCING_MS - (Date.now() - startAt.current));
      timer.current = setTimeout(() => {
        setView(result);
        timer.current = setTimeout(() => setView(null), result.kind === 'error' ? ERROR_MS : RESULT_MS);
      }, wait);
    };
    window.addEventListener(CONTACT_SYNC_EVENT, onSync);
    return () => { window.removeEventListener(CONTACT_SYNC_EVENT, onSync); clear(); };
  }, []);

  if (!view) return null;
  const accent = view.kind === 'error' ? '#ef4444' : view.kind === 'warn' ? '#f59e0b' : '#5a52e0';
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed', right: 20, bottom: 20, zIndex: 6000, display: 'flex', alignItems: 'center', gap: 10,
        background: '#0f1720', color: '#e2e8f0', borderRadius: 10, padding: '10px 14px',
        boxShadow: '0 8px 30px rgba(0,0,0,.35)', fontSize: 12.5, fontWeight: 600,
        fontFamily: "'Open Sans',sans-serif", maxWidth: 340, animation: 'velSyncToastIn .25s ease',
      }}
    >
      {view.kind === 'syncing'
        ? <span style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,.25)', borderTopColor: accent, display: 'inline-block', animation: 'velSpin .7s linear infinite', flexShrink: 0 }} />
        : <span style={{ width: 16, height: 16, borderRadius: '50%', background: accent, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, flexShrink: 0 }}>{view.kind === 'done' ? '✓' : '!'}</span>}
      <span>{view.msg}</span>
    </div>
  );
}
