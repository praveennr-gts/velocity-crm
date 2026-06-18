"use client";
// RecycleBin — soft-deleted contacts (CRM-deleted AND, once unified, contacts
// deleted in the provider), recoverable for 30 days then auto-purged server-side.
// Rendered as a LIST-style table to match the contacts list (same columns, read-
// only) — a triage view, not a browsing one, so no Grid variant. Rows are inert
// (no inline editing, not clickable into detail). Per-row action = Restore only
// (Google glyph when the contact was deleted in the provider); Delete-forever is a
// bulk/secondary action behind a confirm. New "Auto Delete" column shows the purge
// date.
//
// Data source = vApi.getTrash (GET /contacts/trash). Until the backend ships that
// (docs/RECYCLE_BIN.md), a local PREVIEW (lib/crm/localTrash) shows your recent
// CRM deletes behind a banner so the UI is testable; real data always wins.
import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { vApi } from '@/lib/crm/client';
import { getLocalTrash, removeLocalTrash } from '@/lib/crm/localTrash';
import { sColor } from '@/lib/crm/helpers';
import AV from '@/components/crm/AV';
import ProviderGlyph from '@/components/crm/ProviderGlyph';

type TrashRow = {
  id: string; name?: string; email?: string; company?: string; displayAs?: string;
  phone1?: string; status?: string; types?: string[]; source?: string;
  deletedSource?: 'crm' | 'provider'; deletedAt?: string | null;
};

const RETENTION_DAYS = 30;
const TXT = '#1e293b', SUB = '#64748b', BC = '#d5d9e2';
const TH: React.CSSProperties = { textAlign: 'left', padding: '11px 14px', fontSize: 11, fontWeight: 600, color: SUB, textTransform: 'uppercase', letterSpacing: '.5px', background: '#eef1f6', position: 'sticky', top: 0, zIndex: 10, boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}`, whiteSpace: 'nowrap' };
const TD: React.CSSProperties = { padding: '11px 14px', fontSize: 13, color: TXT, boxShadow: 'inset 0 -1px 0 #e5e7eb', verticalAlign: 'middle' };

// Deleted date + retention → purge date + a soft "in N days" hint.
function autoDelete(deletedAt?: string | null): { date: string; hint: string } {
  if (!deletedAt) return { date: '—', hint: '' };
  const base = new Date(deletedAt).getTime();
  if (Number.isNaN(base)) return { date: '—', hint: '' };
  const purge = base + RETENTION_DAYS * 86400000;
  const date = new Date(purge).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const days = Math.ceil((purge - Date.now()) / 86400000);
  return { date, hint: days <= 0 ? 'soon' : `in ${days} day${days !== 1 ? 's' : ''}` };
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
  const allSel = rows.length > 0 && rows.every((c) => sel.has(c.id));

  const doRestore = (ids: string[]) => {
    if (!ids.length || busy) return;
    if (preview) { removeLocalTrash(ids); setLocalRows(getLocalTrash() as TrashRow[]); clearSel(); setNote('Preview — Restore is simulated until the backend is deployed.'); return; }
    setBusy(true);
    Promise.allSettled(ids.map((id) => vApi.restoreContact(id)))
      .then(() => { clearSel(); refresh(); qc.invalidateQueries({ queryKey: ['contacts', 'list'] }); })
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

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, fontFamily: "'Open Sans',sans-serif" }}>
      {/* Header */}
      <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '12px 24px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={onExit} className="vbtn" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} title="Back to Contacts">{ICON.back}</button>
        <span style={{ color: SUB, display: 'inline-flex' }}>{ICON.trash}</span>
        <span style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Recycle Bin</span>
        <span style={{ fontSize: 12.5, color: '#94a3b8', fontWeight: 500 }}>{rows.length} contact{rows.length !== 1 ? 's' : ''}</span>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: '#94a3b8' }}>Deleted contacts are kept {RETENTION_DAYS} days, then permanently removed.</span>
      </div>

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

      {/* Table */}
      <div className="tbl-scroll" style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
        {rows.length === 0 ? (
          <div style={{ padding: 56, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
            <div style={{ display: 'inline-flex', marginBottom: 10, color: '#cbd5e1', transform: 'scale(1.8)' }}>{ICON.trash}</div>
            <div>Your Recycle Bin is empty.</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>Deleted contacts appear here and can be restored for {RETENTION_DAYS} days.</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
            <thead>
              <tr>
                <th style={{ ...TH, width: 44, paddingRight: 0 }}>
                  <input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map((c) => c.id)))} />
                </th>
                <th style={{ ...TH, width: '24%' }}>Name</th>
                <th style={{ ...TH, width: '13%' }}>Phone</th>
                <th style={{ ...TH, width: '12%' }}>Status</th>
                <th style={{ ...TH, width: '15%' }}>Type</th>
                <th style={{ ...TH, width: '12%' }}>Source</th>
                <th style={{ ...TH, width: '14%' }}>Auto Delete</th>
                <th style={{ ...TH, width: '11%', textAlign: 'right' }}>Restore</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const ad = autoDelete(c.deletedAt);
                const isProvider = c.deletedSource === 'provider';
                return (
                  <tr key={c.id}>
                    <td style={{ ...TD, paddingRight: 0 }}><input type="checkbox" checked={sel.has(c.id)} onChange={() => togSel(c.id)} /></td>
                    <td style={TD}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <AV name={dispName(c)} size={32} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: TXT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dispName(c)}</div>
                          {c.email && <div style={{ fontSize: 12, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.email}</div>}
                        </div>
                      </div>
                    </td>
                    <td style={{ ...TD, color: c.phone1 ? TXT : '#cbd5e1', whiteSpace: 'nowrap' }}>{c.phone1 || '—'}</td>
                    <td style={TD}>{c.status ? (<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: sColor(c.status), flexShrink: 0 }} />{c.status}</span>) : <span style={{ color: '#cbd5e1' }}>—</span>}</td>
                    <td style={{ ...TD, color: (c.types && c.types.length) ? TXT : '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{(c.types && c.types.length) ? c.types.join(', ') : '—'}</td>
                    <td style={{ ...TD, color: c.source ? TXT : '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.source || '—'}</td>
                    <td style={TD}>
                      <span style={{ color: TXT }}>{ad.date}</span>
                      {ad.hint && <span style={{ color: '#94a3b8', fontSize: 11.5, marginLeft: 6 }}>{ad.hint}</span>}
                    </td>
                    <td style={{ ...TD, textAlign: 'right' }}>
                      <button onClick={() => doRestore([c.id])} disabled={busy} title={isProvider ? 'Restore (was deleted in Google)' : 'Restore'}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #d4d4e8', background: '#fff', borderRadius: 6, padding: '5px 11px', fontSize: 12, fontWeight: 600, color: 'var(--primary)', cursor: busy ? 'default' : 'pointer' }}>
                        {isProvider ? <ProviderGlyph provider="gmail" size={13} /> : ICON.restore} Restore
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 12, padding: '22px 24px', width: 380, maxWidth: '90vw', boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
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
