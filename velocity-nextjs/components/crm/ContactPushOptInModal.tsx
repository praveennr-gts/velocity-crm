"use client";
// One-time confirmation before Velocity creates CRM contacts in the user's
// connected provider account (e.g. Google Contacts). Styled to match the
// standard app modal (DeleteContactModal): indigo header bar + uppercase title,
// centered body, footer No/Yes action bar.
//
// Three outcomes:
//   • Yes   → consent on; pushes now + going forward (persisted).
//   • No    → declined, PERSISTED (no nag; re-enable via the Sync Contacts toggle).
//   • X     → dismiss WITHOUT deciding → re-prompts next time (nothing saved).
// Clicking the backdrop does nothing — the user must choose Yes / No / X.
import { Ic } from '@/components/crm/Ic';
import { usePathname, useSearchParams } from 'next/navigation';

export default function ContactPushOptInModal({ count, providerLabel, onYes, onNo, onClose }: {
  count: number;
  providerLabel: string;
  onYes: () => void;
  onNo: () => void;
  onClose: () => void;
}) {
  const n = count === 1 ? '1 Contact' : `${count} Contacts`;
  const some = count > 0; // false when enabling with nothing pending (future-only)
  // The "you can activate on Sync Contacts page" hint only helps when the modal
  // pops up SOMEWHERE ELSE (e.g. connecting from the Dashboard). On the Sync
  // Contacts view itself — where the Auto-Create toggle is right there — it's
  // redundant, so hide it there.
  const pathname = usePathname();
  const onSyncContactsPage = pathname === '/contacts' && useSearchParams().get('view') === 'sync';
  const btn = {
    height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center',
    justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12,
    fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif",
    transition: 'all .15s',
  } as const;
  const toPrimary = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; };
  const fromPrimary = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; };
  return (
    // Backdrop has NO onClick — the user must pick Yes / No / X.
    <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 170px))' }} role="dialog" aria-modal="true">
      <div style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'visible', fontFamily: "'Open Sans',sans-serif" }}>
        <div style={{ background: 'var(--primary)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0' }}>
          <Ic name="TabUser" size={18} style={{ color: '#fff' }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Create New Contacts in {providerLabel}</span>
          {/* X dismisses without deciding — re-prompts next time. */}
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        <div style={{ padding: '20px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)', letterSpacing: '.3px', marginBottom: 12 }}>{some ? `${n} in CRM Not in ${providerLabel}` : `All Contacts Already in ${providerLabel}`}</div>
          <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: onSyncContactsPage ? 0 : 10 }}>
            Activate Auto Creating New Contacts in {providerLabel}?
          </div>
          {!onSyncContactsPage && (
            <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>
              If you select No, you can activate on Sync Contacts page.
            </div>
          )}
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <button style={btn} onMouseEnter={toPrimary} onMouseLeave={fromPrimary} onClick={onNo}>No</button>
          <button style={btn} onMouseEnter={toPrimary} onMouseLeave={fromPrimary} onClick={onYes}>Yes</button>
        </div>
      </div>
    </div>
  );
}
