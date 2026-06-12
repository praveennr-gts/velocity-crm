"use client";
// TagsTab — contact-detail Tags tab. Two-pane "Available ↔ Assigned" grid,
// styled to match the other detail tabs (light headers + cards). Rebuilt from
// the legacy crm/js/tabs/tags-tab.jsx two-column layout.
//
// "Available" is the org tag catalog from the existing GET /contacts/lookup/tags
// endpoint (via vApi.getTags) minus what's already assigned. Typing a tag that
// doesn't exist offers a "Create" row. Assign/unassign + Remove All persist
// through the parent `onUpdate` (vApi.updateContact({tags}) + refresh) — the
// same path the row-level tag picker uses. Responsive flex (no fixed-px
// columns) so it never horizontal-scrolls in the narrow detail pane.
import { useState, useMemo, type CSSProperties } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ic } from '../Ic';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';
import ConfirmModal from '../modals/ConfirmModal';
import { vApi } from '@/lib/crm/client';

interface TagsTabProps {
  tags: string[];
  contactId: string;
  onUpdate: (id: string, next: string[]) => void;
}

export default function TagsTab({ tags, contactId, onUpdate }: TagsTabProps) {
  const qc = useQueryClient();
  const { data: catalog = [] } = useQuery({ queryKey: ['tags', 'catalog'], queryFn: () => vApi.getTags() });
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const assigned = tags;
  const q = search.trim();
  const available = useMemo(() => {
    const set = new Set(assigned);
    return catalog
      .filter((t) => !set.has(t))
      .filter((t) => !q || t.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => a.localeCompare(b));
  }, [catalog, assigned, q]);
  const sortedAssigned = useMemo(() => [...assigned].sort((a, b) => a.localeCompare(b)), [assigned]);
  const canCreate = !!q && !catalog.some((t) => t.toLowerCase() === q.toLowerCase()) && !assigned.some((t) => t.toLowerCase() === q.toLowerCase());

  const assign = (t: string) => { if (!assigned.includes(t)) onUpdate(contactId, [...assigned, t]); };
  const unassign = (t: string) => onUpdate(contactId, assigned.filter((x) => x !== t));
  const create = () => { if (!canCreate) return; onUpdate(contactId, [...assigned, q]); setSearch(''); qc.invalidateQueries({ queryKey: ['tags', 'catalog'] }); };

  const card: CSSProperties = { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' };
  const hdr: CSSProperties = { background: '#f8fafc', color: TXTSUB, fontSize: 11, fontWeight: 600, letterSpacing: '.5px', textTransform: 'uppercase', padding: '0 14px', height: 38, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', flexShrink: 0 };
  const row: CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', minHeight: 40, fontSize: 13, borderTop: '1px solid #f1f5f9' };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', padding: '20px 28px', boxSizing: 'border-box', maxWidth: 900 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexShrink: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: TXTSUB, textTransform: 'uppercase', letterSpacing: '.4px' }}>
          {assigned.length} {assigned.length === 1 ? 'Tag' : 'Tags'}
        </div>
        <div style={{ flex: 1 }} />
        {assigned.length > 0 && (
          <button className="tbtn" style={{ height: 28, padding: '0 10px', fontSize: 11, gap: 5 }} title="Remove all tags" onClick={() => setConfirmClear(true)}>
            <Ic name="Trash" size={12} /> Remove all
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 16, flex: 1, minHeight: 0 }}>
        {/* Available */}
        <div style={card}>
          <div style={hdr}><span>Available Tags</span><span style={{ color: '#cbd5e1' }}>{available.length}</span></div>
          <div style={{ padding: 10, borderBottom: '1px solid #f1f5f9', flexShrink: 0 }}>
            <div style={{ position: 'relative' }}>
              <Ic name="Search" size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
              <input value={search} onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && canCreate) create(); }}
                placeholder="Search or add a tag…"
                style={{ paddingLeft: 28, paddingRight: 8, height: 30, borderRadius: 5, border: '1px solid #d4d4e8', fontSize: 12, outline: 'none', color: '#334155', width: '100%', boxSizing: 'border-box', background: '#fff', fontFamily: "'Open Sans',sans-serif" }} />
            </div>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
            {canCreate && (
              <div onClick={create} style={{ ...row, borderTop: 'none', cursor: 'pointer', color: 'var(--primary)', fontWeight: 600 }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
                <Ic name="Plus" size={13} style={{ flexShrink: 0 }} />
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Create “{q}”</span>
              </div>
            )}
            {available.map((t) => (
              <div key={t} onClick={() => assign(t)} style={{ ...row, cursor: 'pointer', color: TXT }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t}</span>
                <Ic name="Plus" size={13} style={{ color: '#94a3b8', flexShrink: 0 }} />
              </div>
            ))}
            {available.length === 0 && !canCreate && (
              <div style={{ padding: 24, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>{q ? 'No matching tags.' : 'All tags assigned.'}</div>
            )}
          </div>
        </div>

        {/* Assigned */}
        <div style={card}>
          <div style={hdr}><span>Assigned Tags</span><span style={{ color: '#cbd5e1' }}>{assigned.length}</span></div>
          <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
            {sortedAssigned.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>No tags yet. Pick from the left or type a new one.</div>
            ) : (
              sortedAssigned.map((t) => (
                <div key={t} style={{ ...row, color: TXTNAME, fontWeight: 500 }}>
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t}</span>
                  <span onClick={() => unassign(t)} title="Remove" style={{ display: 'inline-flex', cursor: 'pointer', color: '#94a3b8', flexShrink: 0 }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#94a3b8'; }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {confirmClear && (
        <ConfirmModal open onClose={() => setConfirmClear(false)} onConfirm={() => { onUpdate(contactId, []); setConfirmClear(false); }}
          iconName="Trash" title="Remove All Tags" itemName={`${assigned.length} ${assigned.length === 1 ? 'tag' : 'tags'}`}
          message="Remove all tags from this contact?" destructive />
      )}
    </div>
  );
}
