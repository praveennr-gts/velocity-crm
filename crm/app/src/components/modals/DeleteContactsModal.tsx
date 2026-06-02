// DeleteContactsModal — bulk (multi-contact) delete confirmation for the
// contacts list selection toolbar. Mirrors the original single-contact
// delete modal (crm/js/cells.jsx:103, "individual" mode) exactly — same
// red header, red item line, two-line body, and No / Yes footer — but
// pluralized for N selected contacts.
import { useEffect } from 'react';
import { Ic } from '../Ic';
import { TXT } from '../../lib/constants';

const GRP_ICON = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{ flexShrink: 0 }}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" /></svg>
);

export interface DeleteContactsModalProps {
  count: number;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteContactsModal({ count, onClose, onConfirm }: DeleteContactsModalProps) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);
  const label = count + ' Contact' + (count !== 1 ? 's' : '');
  const btn: React.CSSProperties = {
    height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid #d5d9e2', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8',
    cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s',
  };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1300, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 180px))' }} onClick={onClose}>
      <div style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'visible' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: '#ef4444', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0' }}>
          {GRP_ICON}
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Delete Contacts</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        <div style={{ padding: '20px 24px', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 12 }}><div style={{ fontSize: 12, fontWeight: 700, color: '#ef4444', letterSpacing: '.3px' }}>{label}</div></div>
          <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>Permanently Delete these Contacts?</div>
          <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>All Data Related to these Contacts will be Removed</div>
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <button style={btn} onMouseEnter={(e) => { e.currentTarget.style.background = '#5a52e0'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = '#5a52e0'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = TXT; e.currentTarget.style.borderColor = '#d5d9e2'; }} onClick={onClose}>No</button>
          <button style={btn} onMouseEnter={(e) => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = '#ef4444'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = TXT; e.currentTarget.style.borderColor = '#d5d9e2'; }} onClick={onConfirm}>Yes</button>
        </div>
      </div>
    </div>
  );
}
