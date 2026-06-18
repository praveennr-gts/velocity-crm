"use client";
// RecycleBin — soft-deleted contacts (deleted_at set), recoverable for 30 days
// then auto-purged server-side. Deliberately INERT: a binned contact shows only
// identifying info + Restore / Delete-forever — no editing, no quick actions, not
// clickable into the editable detail (restore first to act on it). Self-contained
// so it doesn't thread "bin mode" through the main list/grid rendering.
//
// Backend contract: vApi.getTrash / restoreContact / permanentDeleteContact —
// see docs/RECYCLE_BIN.md. Until those endpoints exist the query 404s and we
// render the empty state (retry:false), so this lights up with no rewiring.
import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { vApi } from '@/lib/crm/client';
import { getLocalTrash, removeLocalTrash } from '@/lib/crm/localTrash';
import AV from '@/components/crm/AV';

type TrashRow = { id: string; name?: string; email?: string; company?: string; displayAs?: string; deletedAt?: string | null };

// "Deleted today" / "Deleted 3 days ago" + the purge countdown.
function deletedLabel(deletedAt?: string | null): string {
  if (!deletedAt) return 'Deleted';
  const then = new Date(deletedAt).getTime();
  if (Number.isNaN(then)) return 'Deleted';
  const days = Math.floor((Date.now() - then) / 86400000);
  if (days <= 0) return 'Deleted today';
  if (days === 1) return 'Deleted yesterday';
  return `Deleted ${days} days ago`;
}

const ICON = {
  restore: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7v6h6" /><path d="M3.51 13a9 9 0 1 0 2.13-9.36L3 7" /></svg>,
  trash: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>,
  back: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>,
};

export default function RecycleBin({ onExit }: { onExit: () => void }) {
  const qc = useQueryClient();
  const { data } = useQuery<{ items: TrashRow[]; total: number }>({
    queryKey: ['contacts', 'trash'],
    queryFn: () => vApi.getTrash() as Promise<{ items: TrashRow[]; total: number }>,
    retry: false,
  });
  const backendRows = (data?.items ?? []) as TrashRow[];
  // PREVIEW fallback: until GET /contacts/trash exists, show locally-tracked
  // deletes so the bin is testable. Real backend data always wins when present.
  const [localRows, setLocalRows] = useState<TrashRow[]>([]);
  useEffect(() => { setLocalRows(getLocalTrash() as TrashRow[]); }, []);
  const preview = backendRows.length === 0;
  const rows = preview ? localRows : backendRows;
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<{ ids: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ['contacts', 'trash'] });
  const clearSel = () => setSel(new Set());
  const togSel = (id: string) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const doRestore = (ids: string[]) => {
    if (!ids.length || busy) return;
    if (preview) { removeLocalTrash(ids); setLocalRows(getLocalTrash() as TrashRow[]); clearSel(); setNote('Preview — Restore is simulated until the backend is deployed.'); return; }
    setBusy(true);
    Promise.allSettled(ids.map((id) => vApi.restoreContact(id)))
      .then(() => {
        clearSel(); refresh();
        // Restored contacts re-enter the live list and re-join sync.
        qc.invalidateQueries({ queryKey: ['contacts', 'list'] });
      })
      .finally(() => setBusy(false));
  };
  const doPurge = (ids: string[]) => {
    if (!ids.length || busy) return;
    if (preview) { removeLocalTrash(ids); setLocalRows(getLocalTrash() as TrashRow[]); clearSel(); setConfirm(null); setNote('Preview — Delete forever is simulated until the backend is deployed.'); return; }
    setBusy(true);
    Promise.allSettled(ids.map((id) => vApi.permanentDeleteContact(id)))
      .then(() => { clearSel(); setConfirm(null); refresh(); })
      .finally(() => setBusy(false));
  };

  const dispName = (c: TrashRow) => (c.displayAs === 'company' && c.company ? c.company : c.name) || 'Unnamed';
  const allSel = rows.length > 0 && rows.every((c) => sel.has(c.id));

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* Header */}
      <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '12px 24px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={onExit} className="vbtn" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} title="Back to Contacts">{ICON.back}</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#64748b', display: 'inline-flex' }}>{ICON.trash}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Recycle Bin</span>
          <span style={{ fontSize: 12.5, color: '#94a3b8', fontWeight: 500 }}>{rows.length} contact{rows.length !== 1 ? 's' : ''}</span>
        </div>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: '#94a3b8' }}>Deleted contacts are kept 30 days, then permanently removed.</span>
      </div>

      {/* Preview banner — the bin's real data source (GET /contacts/trash) isn't
          deployed yet, so we show locally-tracked deletes and simulate the actions
          so the UI can be tested. Disappears once the backend returns real data. */}
      {preview && (
        <div style={{ background: '#fffbeb', borderBottom: '1px solid #fde68a', color: '#92400e', padding: '8px 24px', fontSize: 12, lineHeight: 1.4, flexShrink: 0 }}>
          <strong>Preview</strong> — showing locally-tracked deletes so you can test the layout. Restore &amp; Delete&nbsp;forever are simulated here; they go live once the backend is deployed.
        </div>
      )}
      {note && (
        <div style={{ background: '#eef0ff', borderBottom: '1px solid #d4d4e8', color: '#5a52e0', padding: '7px 24px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <span>{note}</span>
          <button onClick={() => setNote(null)} style={{ marginLeft: 'auto', border: 'none', background: 'transparent', color: '#5a52e0', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* Body */}
      <div className="tbl-scroll" style={{ flex: 1, minHeight: 0, padding: '0 24px' }}>
        {rows.length === 0 ? (
          <div style={{ padding: 56, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
            <div style={{ display: 'inline-flex', marginBottom: 10, color: '#cbd5e1', transform: 'scale(1.8)' }}>{ICON.trash}</div>
            <div>Your Recycle Bin is empty.</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>Deleted contacts appear here and can be restored for 30 days.</div>
          </div>
        ) : (
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 6px', fontSize: 12, color: '#64748b', cursor: 'pointer' }}>
              <input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map((c) => c.id)))} />
              Select all
            </label>
            {rows.map((c) => {
              const checked = sel.has(c.id);
              return (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 6px', borderTop: '1px solid #eef1f6' }}>
                  <input type="checkbox" checked={checked} onChange={() => togSel(c.id)} />
                  <AV name={dispName(c)} size={34} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dispName(c)}</div>
                    <div style={{ fontSize: 12, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.email || '—'}{c.email && c.deletedAt ? ' · ' : ''}{deletedLabel(c.deletedAt)}</div>
                  </div>
                  <button onClick={() => doRestore([c.id])} disabled={busy} title="Restore"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #d4d4e8', background: '#fff', borderRadius: 6, padding: '5px 11px', fontSize: 12, fontWeight: 600, color: 'var(--primary)', cursor: busy ? 'default' : 'pointer' }}>
                    {ICON.restore} Restore
                  </button>
                  <button onClick={() => setConfirm({ ids: [c.id] })} disabled={busy} title="Delete forever"
                    style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #f0c8c8', background: '#fff', borderRadius: 6, padding: '5px 9px', color: '#dc2626', cursor: busy ? 'default' : 'pointer' }}>
                    {ICON.trash}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bulk bar */}
      {sel.size > 0 && (
        <div style={{ flexShrink: 0, background: '#1A1A1A', borderTop: '2px solid var(--primary)', padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.04em', textTransform: 'uppercase' }}>{sel.size} selected</span>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: 12 }}>
            <button onClick={() => doRestore(Array.from(sel))} disabled={busy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 36, padding: '0 16px', borderRadius: 5, border: '1px solid #414141', background: '#1A1A1A', color: '#fff', fontSize: 11, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', cursor: busy ? 'default' : 'pointer' }}>
              {ICON.restore} Restore
            </button>
            <button onClick={() => setConfirm({ ids: Array.from(sel) })} disabled={busy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 36, padding: '0 16px', borderRadius: 5, border: '1px solid #5b2424', background: '#1A1A1A', color: '#f87171', fontSize: 11, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', cursor: busy ? 'default' : 'pointer' }}>
              {ICON.trash} Delete forever
            </button>
          </div>
          <button onClick={clearSel} style={{ width: 36, height: 36, borderRadius: 5, border: '1px solid #414141', background: '#1A1A1A', color: '#fff', cursor: 'pointer' }}>✕</button>
        </div>
      )}

      {/* Delete-forever confirm — irreversible, so always confirm. */}
      {confirm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,32,.45)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => !busy && setConfirm(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 12, padding: '22px 24px', width: 380, maxWidth: '90vw', boxShadow: '0 20px 60px rgba(0,0,0,.3)', fontFamily: "'Open Sans',sans-serif" }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
              <span style={{ color: '#dc2626', display: 'inline-flex' }}>{ICON.trash}</span>
              <span style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>Delete forever?</span>
            </div>
            <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.5, marginBottom: 18 }}>
              {confirm.ids.length === 1 ? 'This contact' : `These ${confirm.ids.length} contacts`} will be permanently deleted. This can&rsquo;t be undone.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={() => setConfirm(null)} disabled={busy} style={{ border: '1px solid #d4d4e8', background: '#fff', borderRadius: 6, padding: '8px 16px', fontSize: 13, fontWeight: 600, color: '#475569', cursor: 'pointer' }}>Cancel</button>
              <button onClick={() => doPurge(confirm.ids)} disabled={busy} style={{ border: 'none', background: '#dc2626', borderRadius: 6, padding: '8px 16px', fontSize: 13, fontWeight: 700, color: '#fff', cursor: busy ? 'default' : 'pointer' }}>Delete forever</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
