// ContactsBulkBar — the dark fixed footer that appears when 1+ contacts
// are selected in the list view. Ported verbatim from
// crm/js/contacts-page.jsx (ContactsBulkBar, line 1185).
//
// Layout: count badge + "Contacts" label on the left, the action buttons
// (Status / Type / Tags / Delete) centered, and a clear (X) button on the
// right. Status / Type open upward dropdowns of options; Tags opens the
// batch TwoColModal; Delete fires immediately; X clears the selection.
import { useState } from 'react';
import { Ic, type IcName } from './Ic';
import { TXTNAME } from '../lib/constants';
import TwoColModal from './modals/TwoColModal';

export interface ContactsBulkBarProps {
  count: number;
  onClear: () => void;
  onStatus: (s: string) => void;
  onType: (t: string) => void;
  onDelete: () => void;
  statuses: readonly string[] | string[];
  types: readonly string[] | string[];
  tags: string[];
  onAddTag: (t: string) => void;
  onDeleteTag?: (t: string) => void;
  onBulkApplyTags: (ts: string[]) => void;
  onBulkReplaceTags: (ts: string[]) => void;
}

interface BulkAction {
  key: string;
  label: string;
  icon: IcName;
  sz: number;
  opts?: readonly string[] | string[];
  onPick?: (o: string) => void;
}

export default function ContactsBulkBar({
  count, onClear, onStatus, onType, onDelete, statuses, types, tags,
  onAddTag, onDeleteTag, onBulkApplyTags, onBulkReplaceTags,
}: ContactsBulkBarProps) {
  const [dd, setDd] = useState<string | null>(null);
  const [tagModal, setTagModal] = useState(false);
  const TAG_ICON = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>
  );
  const selLabel = count + ' Contact' + (count !== 1 ? 's' : '');
  const actions: BulkAction[] = [
    { key: 'status', label: 'Status', icon: 'Signal', sz: 15, opts: statuses, onPick: onStatus },
    { key: 'type', label: 'Type', icon: 'UserType', sz: 16, opts: types, onPick: onType },
    { key: 'tag', label: 'Tags', icon: 'Tag', sz: 15 },
    { key: 'delete', label: 'Delete', icon: 'Trash', sz: 16 },
  ];
  return (
    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1100, padding: '18px 34px', background: '#1A1A1A', borderTop: '2px solid #5a52e0', display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <div style={{ minWidth: 24, height: 24, borderRadius: 999, background: '#F4BD58', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 7px', fontSize: 11, fontWeight: 700, color: '#1A1A1A', lineHeight: 1 }}>{count}</div>
        <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.04em', textTransform: 'uppercase' }}>Contacts</span>
      </div>
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap', position: 'relative' }}>
        {actions.map((a) => (
          <div key={a.key} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => { if (a.key === 'delete') { onDelete(); return; } if (a.key === 'tag') { setTagModal(true); return; } setDd(dd === a.key ? null : a.key); }}
              style={{ height: 36, minWidth: 132, padding: '0 14px', borderRadius: 5, border: '1px solid #414141', background: '#1A1A1A', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 11, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', cursor: 'pointer', transition: 'all .15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#000'; e.currentTarget.style.color = '#F4BD58'; const svg = e.currentTarget.querySelector('.bulk-ic svg') as SVGElement | null; if (svg) svg.style.color = '#F4BD58'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#1A1A1A'; e.currentTarget.style.color = '#fff'; const svg = e.currentTarget.querySelector('.bulk-ic svg') as SVGElement | null; if (svg) svg.style.color = '#818cf8'; }}
            >
              <span className="bulk-ic" style={{ display: 'flex', alignItems: 'center' }}><Ic name={a.icon} size={a.sz} style={{ color: '#818cf8' }} /></span>
              <span>{a.label}</span>
            </button>
            {dd === a.key && a.opts && (
              <div style={{ position: 'absolute', bottom: '100%', left: 0, marginBottom: 6, background: '#fff', borderRadius: 8, boxShadow: '0 4px 20px rgba(0,0,0,.18)', minWidth: 160, maxHeight: 240, overflow: 'auto', zIndex: 10 }}>
                {a.opts.map((o) => (
                  <div key={o} onClick={() => { a.onPick?.(o); setDd(null); }} style={{ padding: '8px 14px', fontSize: 12, color: TXTNAME, cursor: 'pointer' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f0f4ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>{o}</div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onClear}
        style={{ width: 36, height: 36, borderRadius: 5, border: '1px solid #414141', background: '#1A1A1A', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, transition: 'all .15s' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#000'; const svg = e.currentTarget.querySelector('svg'); if (svg) svg.style.color = '#F4BD58'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = '#1A1A1A'; const svg = e.currentTarget.querySelector('svg'); if (svg) svg.style.color = '#fff'; }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#fff' }}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
      </button>
      {tagModal && (
        <TwoColModal
          open={tagModal}
          onClose={() => setTagModal(false)}
          title="Tags"
          icon={TAG_ICON}
          iconName="Tag"
          contactName={selLabel}
          allItems={tags}
          assigned={[]}
          onToggle={() => {}}
          onAddNew={onAddTag}
          onDelete={onDeleteTag}
          singularLabel="Tag"
          newPlaceholder="Add Tag"
          batchMode
          onBulkApply={onBulkApplyTags}
          onBulkReplace={onBulkReplaceTags}
        />
      )}
    </div>
  );
}
