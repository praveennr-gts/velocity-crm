"use client";
// Review Duplicates — lists likely-duplicate contact groups (from
// lib/crm/dedup.findDuplicateGroups) and lets the agent pick a survivor and
// merge, or mark a group "not duplicates" (dismiss from the list).
//
// Detection is client-side + pure; the actual merge is delegated to `onMerge`
// (wired to POST /contacts/:id/merge once the backend lands — see
// docs/features/contact-dedup.md). Self-contained: no entry point in
// Contacts.tsx yet, so this can't conflict with the open PR #48.
import { useEffect, useMemo, useState } from 'react';
import { Ic } from '../Ic';
import { findDuplicateGroups, suggestSurvivor, reasonLabel, type DedupContact, type DuplicateGroup } from '@/lib/crm/dedup';

export interface DuplicatesModalProps {
  contacts: DedupContact[];
  onMerge: (survivorId: string, mergeIds: string[]) => void | Promise<void>;
  onClose: () => void;
}

export default function DuplicatesModal({ contacts, onMerge, onClose }: DuplicatesModalProps) {
  const allGroups = useMemo(() => findDuplicateGroups(contacts), [contacts]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [survivors, setSurvivors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const groups = allGroups.filter((g) => !dismissed.has(g.key));

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const survivorOf = (g: DuplicateGroup) => survivors[g.key] ?? suggestSurvivor(g).id;
  const setSurvivor = (key: string, id: string) => setSurvivors((p) => ({ ...p, [key]: id }));
  const dismiss = (key: string) => setDismissed((p) => new Set(p).add(key));
  const doMerge = async (g: DuplicateGroup) => {
    const sid = survivorOf(g);
    const ids = g.contacts.map((c) => c.id).filter((id) => id !== sid);
    if (!ids.length) return;
    setBusy(g.key);
    try { await onMerge(sid, ids); dismiss(g.key); }
    finally { setBusy(null); }
  };

  const line = (c: DedupContact) => [c.email, c.phone1].filter(Boolean).join('  ·  ') || (c.company ? String(c.company) : '—');
  const badge = (g: DuplicateGroup) => g.reasons.map(reasonLabel).join(' · ');

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1300, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 280px))' }} onClick={onClose}>
      <div style={{ width: 520, maxWidth: 'calc(100vw - 32px)', background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden', fontFamily: "'Open Sans',sans-serif", display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 64px)' }} onClick={(e) => e.stopPropagation()}>
        {/* Header — standard purple, matching the app's informational modals */}
        <div style={{ background: 'var(--primary)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, WebkitFontSmoothing: 'antialiased', flexShrink: 0 }}>
          <Ic name="Copy" size={16} style={{ color: '#fff' }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Review Duplicates</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.8)' }}>{groups.length ? `· ${groups.length} group${groups.length !== 1 ? 's' : ''}` : ''}</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}><Ic name="X" size={15} /></div>
        </div>

        {/* Body — scrollable list of duplicate groups */}
        <div style={{ padding: groups.length ? '14px 16px' : '32px 16px', overflowY: 'auto', flex: 1 }}>
          {!groups.length ? (
            <div style={{ textAlign: 'center', color: '#64748b' }}>
              <div style={{ display: 'inline-flex', marginBottom: 10, color: 'var(--success)' }}><Ic name="Check" size={28} /></div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>No duplicates found</div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Every contact looks unique by email, phone, and name.</div>
            </div>
          ) : groups.map((g) => {
            const sid = survivorOf(g);
            return (
              <div key={g.key} style={{ border: '1px solid #e2e8f0', borderRadius: 10, marginBottom: 12, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#f8fafc', borderBottom: '1px solid #eef1f6' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: g.confidence === 'high' ? 'var(--amber-700)' : '#94a3b8', background: g.confidence === 'high' ? 'var(--amber-50)' : '#f1f5f9', border: `1px solid ${g.confidence === 'high' ? 'rgba(var(--amber-700-rgb),.35)' : '#e2e8f0'}`, borderRadius: 4, padding: '2px 7px' }}>{g.confidence === 'high' ? 'Likely' : 'Possible'}</span>
                  <span style={{ fontSize: 12, color: '#64748b' }}>{badge(g)}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 11, color: '#94a3b8' }}>{g.contacts.length} contacts</span>
                </div>
                <div style={{ padding: '4px 0' }}>
                  {g.contacts.map((c) => {
                    const keep = c.id === sid;
                    return (
                      <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 12px', cursor: 'pointer' }}>
                        <input type="radio" name={`surv-${g.key}`} checked={keep} onChange={() => setSurvivor(g.key, c.id)} style={{ accentColor: 'var(--primary)', cursor: 'pointer' }} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name || '(no name)'}</div>
                          <div style={{ fontSize: 11.5, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{line(c)}</div>
                        </div>
                        <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: keep ? 'var(--primary)' : '#cbd5e1' }}>{keep ? 'Keep' : 'Merge'}</span>
                      </label>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '8px 12px', borderTop: '1px solid #eef1f6', background: '#fcfcfd' }}>
                  <button onClick={() => dismiss(g.key)} disabled={!!busy} style={{ height: 28, padding: '0 12px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 11.5, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif" }}>Not duplicates</button>
                  <button onClick={() => doMerge(g)} disabled={busy === g.key} style={{ height: 28, padding: '0 14px', borderRadius: 6, border: '1px solid var(--primary)', background: 'var(--primary)', fontSize: 11.5, fontWeight: 600, color: '#fff', cursor: busy === g.key ? 'default' : 'pointer', opacity: busy === g.key ? .6 : 1, fontFamily: "'Open Sans',sans-serif" }}>{busy === g.key ? 'Merging…' : `Merge ${g.contacts.length - 1} into selected`}</button>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', padding: '0 20px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <button onClick={onClose} style={{ height: 32, padding: '0 20px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>Done</button>
        </div>
      </div>
    </div>
  );
}
