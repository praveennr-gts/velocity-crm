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
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onSync = (e: Event) => {
      const d = ((e as CustomEvent<Detail>).detail || {}) as Detail;
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (d.phase === 'start') {
        setView({ kind: 'syncing', msg: 'Syncing contacts…' }); // holds until done/error
        return;
      }
      if (d.phase === 'error') {
        setView({ kind: 'error', msg: 'Sync failed — try reconnecting' });
        hideTimer.current = setTimeout(() => setView(null), 4500);
        return;
      }
      const moved = (d.pushed || 0) + (d.linked || 0);
      if (d.scopeBlocked) setView({ kind: 'warn', msg: 'Google sync needs Contacts access' });
      else if (moved > 0) setView({ kind: 'done', msg: `Synced ${moved} contact${moved !== 1 ? 's' : ''} to Google` });
      else if ((d.pulledEdits || 0) > 0) setView({ kind: 'done', msg: 'Contacts updated' });
      else setView({ kind: 'done', msg: 'Contacts up to date' });
      hideTimer.current = setTimeout(() => setView(null), 3000);
    };
    window.addEventListener(CONTACT_SYNC_EVENT, onSync);
    return () => { window.removeEventListener(CONTACT_SYNC_EVENT, onSync); if (hideTimer.current) clearTimeout(hideTimer.current); };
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
