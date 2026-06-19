"use client";
// ContactsBulkBar — the dark fixed footer that appears when 1+ contacts
// are selected in the list view. The bar layout is ported verbatim from
// crm/js/contacts-page.jsx (ContactsBulkBar, line 1185): count badge +
// "Contacts" label on the left, Status / Type / Tags / Delete actions
// centered, and a clear (X) button on the right.
//
// DESIGN NOTE — deviation from :8000: the original applied Status / Type
// instantly from a small dropdown and deleted with NO confirmation.
// Because these are bulk (multi-contact) operations, each button now
// opens a proper modal so the user explicitly confirms the action:
//   • Status / Type → BulkPickModal (single-select picker + Apply)
//   • Tags          → TwoColModal (batch Replace / Append) — unchanged
//   • Delete        → ConfirmModal (destructive)
import { useState } from 'react';
import { Ic, type IcName } from './Ic';
import BulkPickModal from './modals/BulkPickModal';
import DeleteContactsModal from './modals/DeleteContactsModal';
import TwoColModal from './modals/TwoColModal';

export interface ContactsBulkBarProps {
  count: number;
  onClear: () => void;
  onStatus: (s: string) => void;
  contactCount: number;
  groupCount: number;
  onDeleteContacts: () => void;
  onDeleteGroups: () => void;
  statuses: readonly string[] | string[];
  types: readonly string[] | string[];
  tags: string[];
  onAddTag: (t: string) => void;
  onDeleteTag?: (t: string) => void;
  onBulkApplyTags: (ts: string[]) => void;
  onBulkReplaceTags: (ts: string[]) => void;
  onBulkApplyTypes: (ts: string[]) => void;
  onBulkReplaceTypes: (ts: string[]) => void;
  // Recycle Bin mode — replaces Status/Type/Tags/Delete with Restore + Delete,
  // reusing the exact bar + button styling. Restore recovers; Delete permanently
  // removes (Contacts shows the confirm).
  binMode?: boolean;
  onRestore?: () => void;
  onPurge?: () => void;
}

type BulkModal = 'status' | 'type' | 'tag' | 'delete' | null;

interface BulkAction { key: Exclude<BulkModal, null>; label: string; icon: IcName; sz: number; }

export default function ContactsBulkBar({
  count, onClear, onStatus, statuses, types, tags,
  onAddTag, onDeleteTag, onBulkApplyTags, onBulkReplaceTags,
  onBulkApplyTypes, onBulkReplaceTypes,
  contactCount, groupCount, onDeleteContacts, onDeleteGroups,
  binMode, onRestore, onPurge,
}: ContactsBulkBarProps) {
  const [modal, setModal] = useState<BulkModal>(null);
  const TAG_ICON = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>
  );
  const selLabel = count + ' Contact' + (count !== 1 ? 's' : '');
  const actions: BulkAction[] = [
    { key: 'status', label: 'Status', icon: 'Signal', sz: 15 },
    { key: 'type', label: 'Type', icon: 'UserType', sz: 16 },
    { key: 'tag', label: 'Tags', icon: 'Tag', sz: 15 },
    { key: 'delete', label: 'Delete', icon: 'Trash', sz: 16 },
  ];
  return (
    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1100, padding: '18px 34px', background: '#1A1A1A', borderTop: '2px solid var(--primary)', display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <div style={{ minWidth: 24, height: 24, borderRadius: 999, background: 'var(--brand-gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 7px', fontSize: 11, fontWeight: 700, color: '#1A1A1A', lineHeight: 1 }}>{count}</div>
        <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.04em', textTransform: 'uppercase' }}>Contacts</span>
      </div>
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap', position: 'relative' }}>
        {binMode ? [{ key: 'restore', label: 'Restore', icon: 'RotateCcw' as IcName, sz: 15, onClick: onRestore }, { key: 'bindelete', label: 'Delete', icon: 'Trash' as IcName, sz: 16, onClick: onPurge }].map((a) => (
          <div key={a.key} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={a.onClick}
              style={{ height: 36, minWidth: 132, padding: '0 14px', borderRadius: 5, border: '1px solid #414141', background: '#1A1A1A', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 11, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', cursor: 'pointer', transition: 'all .15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#000'; e.currentTarget.style.color = 'var(--brand-gold)'; const svg = e.currentTarget.querySelector('.bulk-ic svg') as SVGElement | null; if (svg) svg.style.color = 'var(--brand-gold)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#1A1A1A'; e.currentTarget.style.color = '#fff'; const svg = e.currentTarget.querySelector('.bulk-ic svg') as SVGElement | null; if (svg) svg.style.color = 'var(--icon-indigo)'; }}
            >
              <span className="bulk-ic" style={{ display: 'flex', alignItems: 'center' }}><Ic name={a.icon} size={a.sz} style={{ color: 'var(--icon-indigo)' }} /></span>
              <span>{a.label}</span>
            </button>
          </div>
        )) : actions.map((a) => (
          <div key={a.key} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setModal(a.key)}
              style={{ height: 36, minWidth: 132, padding: '0 14px', borderRadius: 5, border: '1px solid #414141', background: '#1A1A1A', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 11, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', cursor: 'pointer', transition: 'all .15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#000'; e.currentTarget.style.color = 'var(--brand-gold)'; const svg = e.currentTarget.querySelector('.bulk-ic svg') as SVGElement | null; if (svg) svg.style.color = 'var(--brand-gold)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#1A1A1A'; e.currentTarget.style.color = '#fff'; const svg = e.currentTarget.querySelector('.bulk-ic svg') as SVGElement | null; if (svg) svg.style.color = 'var(--icon-indigo)'; }}
            >
              <span className="bulk-ic" style={{ display: 'flex', alignItems: 'center' }}><Ic name={a.icon} size={a.sz} style={{ color: 'var(--icon-indigo)' }} /></span>
              <span>{a.label}</span>
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onClear}
        style={{ width: 36, height: 36, borderRadius: 5, border: '1px solid #414141', background: '#1A1A1A', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, transition: 'all .15s' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#000'; const svg = e.currentTarget.querySelector('svg'); if (svg) svg.style.color = 'var(--brand-gold)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = '#1A1A1A'; const svg = e.currentTarget.querySelector('svg'); if (svg) svg.style.color = '#fff'; }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#fff' }}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
      </button>

      {modal === 'status' && (
        <BulkPickModal open onClose={() => setModal(null)} title="Status" iconName="Signal" count={count} options={statuses} onApply={(v) => { onStatus(v); setModal(null); }} applyLabel="Apply" showStatusDot confirmTitle="Replace Status" confirmMessage={() => 'Replace Existing Status to:'} />
      )}
      {modal === 'type' && (
        <BulkPickModal open onClose={() => setModal(null)} title="Type" iconName="TabUser" count={count} options={types} multiSelect pluralNoun="Types" onAppend={(vs) => { onBulkApplyTypes(vs); setModal(null); }} onReplace={(vs) => { onBulkReplaceTypes(vs); setModal(null); }} />
      )}
      {modal === 'delete' && (
        <DeleteContactsModal
          contactCount={contactCount}
          groupCount={groupCount}
          onDeleteContacts={onDeleteContacts}
          onDeleteGroups={onDeleteGroups}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'tag' && (
        <TwoColModal
          open
          onClose={() => setModal(null)}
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
          zIndex={1200}
        />
      )}
    </div>
  );
}
