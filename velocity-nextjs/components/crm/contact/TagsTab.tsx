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
import ManageListModal from '../modals/ManageListModal';
import { useContactsData } from '@/components/crm/pages/Contacts';
import { vApi } from '@/lib/crm/client';

interface TagsTabProps {
  tags: string[];
  contactId: string;
  onUpdate: (id: string, next: string[]) => void;
}

export default function TagsTab({ tags, contactId, onUpdate }: TagsTabProps) {
  const qc = useQueryClient();
  const { data: catalog = [] } = useQuery({ queryKey: ['tags', 'catalog'], queryFn: () => vApi.getTags() });
  const { data: contactsData } = useContactsData();
  const allContacts = useMemo(() => (contactsData?.contacts ?? []) as Array<{ id: string; tags?: string[] }>, [contactsData]);
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  // Tags added in the Manage modal that no contact carries yet. The backend
  // catalog is derived from contacts' tags (lookup/tags), so an unassigned tag
  // only exists client-side until it's assigned to someone — same semantics as
  // the legacy Manage Tags modal and the list page's `extraTags`.
  const [extraTags, setExtraTags] = useState<string[]>([]);

  const assigned = tags;
  const q = search.trim();
  const catalogAll = useMemo(() => Array.from(new Set([...catalog, ...extraTags])).sort((a, b) => a.localeCompare(b)), [catalog, extraTags]);
  const available = useMemo(() => {
    const set = new Set(assigned);
    return catalogAll
      .filter((t) => !set.has(t))
      .filter((t) => !q || t.toLowerCase().includes(q.toLowerCase()));
  }, [catalogAll, assigned, q]);
  const sortedAssigned = useMemo(() => [...assigned].sort((a, b) => a.localeCompare(b)), [assigned]);
  const canCreate = !!q && !catalogAll.some((t) => t.toLowerCase() === q.toLowerCase()) && !assigned.some((t) => t.toLowerCase() === q.toLowerCase());

  const assign = (t: string) => { if (!assigned.includes(t)) onUpdate(contactId, [...assigned, t]); };
  const unassign = (t: string) => onUpdate(contactId, assigned.filter((x) => x !== t));
  const create = () => { if (!canCreate) return; onUpdate(contactId, [...assigned, q]); setSearch(''); qc.invalidateQueries({ queryKey: ['tags', 'catalog'] }); };

  // ── Manage Tags (catalog-level) ──────────────────────────────────────
  // Mirrors the list page's Manage Types/Sources cascade: rename/delete walk
  // every contact carrying the tag and persist via the API. The current
  // contact goes through the parent `onUpdate` so the detail page stays in
  // sync; other contacts PATCH directly.
  const setContactTags = (cid: string, next: string[]): Promise<unknown> => {
    if (cid === contactId) { onUpdate(cid, next); return Promise.resolve(); }
    return vApi.updateContact(cid, { tags: next });
  };
  const afterCascade = (ps: Promise<unknown>[]) => {
    Promise.allSettled(ps).then((rs) => {
      rs.forEach((r) => { if (r.status === 'rejected') console.error('[TagsTab] cascade update failed:', r.reason); });
      qc.invalidateQueries({ queryKey: ['tags', 'catalog'] });
      qc.invalidateQueries({ queryKey: ['contacts', 'list'] });
    });
  };
  const manageAdd = (v: string) => setExtraTags((p) => (p.includes(v) ? p : [...p, v]));
  const manageRename = (oldV: string, newV: string) => {
    setExtraTags((p) => p.map((t) => (t === oldV ? newV : t)));
    afterCascade(allContacts
      .filter((c) => (c.tags || []).includes(oldV))
      .map((c) => setContactTags(c.id, (c.tags || []).map((t) => (t === oldV ? newV : t)))));
  };
  const manageDelete = (v: string) => {
    setExtraTags((p) => p.filter((t) => t !== v));
    afterCascade(allContacts
      .filter((c) => (c.tags || []).includes(v))
      .map((c) => setContactTags(c.id, (c.tags || []).filter((t) => t !== v))));
  };

  const card: CSSProperties = { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' };
  // Header bar — same recipe as the app's table headers (Tasks/Deals TH).
  const hdr: CSSProperties = { background: '#eef1f6', color: '#94a3b8', fontSize: 11, fontWeight: 600, letterSpacing: '.5px', textTransform: 'uppercase', padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', flexShrink: 0 };
  const row: CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', minHeight: 40, fontSize: 13, borderTop: '1px solid #f1f5f9' };
  // Toolbar search — same recipe as the Events tab toolbar input.
  const inputWrap: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', height: 30, boxSizing: 'border-box', width: 220 };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Toolbar — matches the Tasks/Events tabs (20px/28px, 30px controls) */}
      <div style={{ padding: '20px 28px', display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
        <div style={inputWrap}>
          <Ic name="Search" size={13} style={{ color: '#94a3b8', flexShrink: 0 }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && canCreate) create(); }}
            placeholder="Search or add a tag…"
            style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 12, color: '#334155', flex: 1, minWidth: 0, fontFamily: 'inherit' }} />
          {search && (
            <div onClick={() => setSearch('')} style={{ cursor: 'pointer', color: '#94a3b8', display: 'flex', alignItems: 'center', padding: 2 }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
            </div>
          )}
        </div>
        <div style={{ flex: 1 }} />
        <button className="aicon" title="Manage tags" onClick={() => setManageOpen(true)} style={{ width: 30, height: 30, cursor: 'pointer', background: manageOpen ? 'var(--primary)' : undefined, borderColor: manageOpen ? 'var(--primary)' : undefined, color: manageOpen ? '#fff' : undefined }}>
          <Ic name="Settings" size={14} />
        </button>
        {assigned.length > 0 && (
          <button className="aicon aicon-danger" title="Remove all tags" onClick={() => setConfirmClear(true)} style={{ width: 30, height: 30, cursor: 'pointer' }}>
            <Ic name="Trash" size={14} />
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 20, flex: 1, minHeight: 0, padding: '0 28px 28px' }}>
        {/* Available */}
        <div style={card}>
          <div style={hdr}><span>Available Tags</span><span style={{ color: '#cbd5e1' }}>{available.length}</span></div>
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
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f9fafb'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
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

      {/* Manage Tags — same ManageListModal as Manage Types/Sources; renames
          and deletes cascade across every contact carrying the tag. */}
      <ManageListModal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title="Manage Tags"
        icon="Tag"
        items={catalogAll}
        onAdd={manageAdd}
        onRename={manageRename}
        onDelete={manageDelete}
        contacts={allContacts}
        contactKey="tags"
      />
    </div>
  );
}
