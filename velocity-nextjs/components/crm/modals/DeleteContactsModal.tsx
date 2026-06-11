"use client";
// DeleteContactsModal — bulk (multi-contact) delete confirmation for the
// contacts list selection toolbar. Mirrors the single-contact delete
// modal (crm/js/cells.jsx:103) styling, but handles a bulk selection
// that may mix plain contacts AND multi-person "group" contacts.
//
// Because deleting a group also removes all its people (a bigger blast
// radius), the two are deleted SEPARATELY and deliberately:
//   • contacts only  → single red modal, "Delete Contacts".
//   • groups only    → single red modal, "Delete Contact Groups".
//   • mixed          → two tabs (Delete Contacts | Delete Groups); each
//     tab deletes only its category. After one category is deleted the
//     parent drops it from the selection, so this modal re-renders into
//     the single-category mode for whatever's left (or closes when the
//     selection is empty).
import { useEffect, useState } from 'react';
import { Ic } from '../Ic';

const PERSON_ICON = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{ flexShrink: 0 }}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" /></svg>
);
const GRP_ICON = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{ flexShrink: 0 }}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" /></svg>
);

export interface DeleteContactsModalProps {
  contactCount: number;
  groupCount: number;
  onDeleteContacts: () => void;
  onDeleteGroups: () => void;
  onClose: () => void;
}

export default function DeleteContactsModal({ contactCount, groupCount, onDeleteContacts, onDeleteGroups, onClose }: DeleteContactsModalProps) {
  const mixed = contactCount > 0 && groupCount > 0;
  const [tab, setTab] = useState<'contacts' | 'groups'>('contacts');
  // When the selection isn't mixed, the active category is forced by
  // whichever count is non-zero (ignores the tab state).
  const active: 'contacts' | 'groups' = mixed ? tab : (contactCount > 0 ? 'contacts' : 'groups');

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const count = active === 'contacts' ? contactCount : groupCount;
  const label = count + (active === 'contacts' ? ' Contact' : ' Contact Group') + (count !== 1 ? 's' : '');
  const title = active === 'contacts' ? 'Delete Contacts' : 'Delete Contact Groups';
  const icon = active === 'contacts' ? PERSON_ICON : GRP_ICON;
  const question = active === 'contacts' ? 'Permanently Delete these Contacts?' : 'Permanently Delete these Contact Groups?';
  const note = active === 'contacts'
    ? 'All Data Related to these Contacts will be Removed'
    : 'All Contacts in these Groups & Related Data will be Removed';
  const onYes = () => { if (active === 'contacts') onDeleteContacts(); else onDeleteGroups(); };

  const btn: React.CSSProperties = {
    height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid #d5d9e2', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8',
    cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s',
  };
  const tabs: Array<{ key: 'contacts' | 'groups'; label: string; icon: 'TabUser' | 'TabGroup' }> = [
    { key: 'contacts', label: 'Delete Contacts', icon: 'TabUser' },
    { key: 'groups', label: 'Delete Groups', icon: 'TabGroup' },
  ];

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1300, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 180px))' }} onClick={onClose}>
      <div style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'visible' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: 'var(--danger)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0' }}>
          {icon}
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>{title}</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        {mixed && (
          <div style={{ display: 'flex', borderBottom: '1px solid #b0b8c4', flexShrink: 0 }}>
            {tabs.map((t, idx, arr) => {
              const a = tab === t.key;
              return (
                <div key={t.key} onClick={() => setTab(t.key)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px 8px', cursor: 'pointer', fontSize: 10, fontWeight: a ? 700 : 600, color: a ? 'var(--danger)' : '#64748b', background: a ? '#fef2f2' : '#eceef2', letterSpacing: '.3px', textTransform: 'uppercase', transition: 'all .15s', borderRight: idx < arr.length - 1 ? '1px solid #b0b8c4' : 'none', gap: 6, lineHeight: 1 }} onMouseEnter={(e) => { if (!a) e.currentTarget.style.background = '#e2e5eb'; }} onMouseLeave={(e) => { if (!a) e.currentTarget.style.background = '#eceef2'; }}>
                  <Ic name={t.icon} size={13} />{t.label}
                </div>
              );
            })}
          </div>
        )}
        <div style={{ padding: '20px 24px', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 12 }}><div style={{ fontSize: 12, fontWeight: 700, color: 'var(--danger)', letterSpacing: '.3px' }}>{label}</div></div>
          <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>{question}</div>
          <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>{note}</div>
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <button style={btn} onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d5d9e2'; }} onClick={onClose}>No</button>
          <button style={btn} onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--danger)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--danger)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d5d9e2'; }} onClick={onYes}>Yes</button>
        </div>
      </div>
    </div>
  );
}
