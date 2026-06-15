"use client";
// One-time confirmation before Velocity adds CRM contacts INTO the user's
// connected provider account (e.g. Google Contacts). Shown on first connect
// when there are contacts that would be created. "Sync Contacts" opts in
// (persisted; silent thereafter); "Not Now" keeps sync one-way (provider → CRM)
// and is re-offered later via Sync Now. Styled to match the standard app modal
// (DeleteContactModal): indigo header bar + uppercase title, centered body,
// footer action bar.
import { Ic } from '@/components/crm/Ic';

export default function ContactPushOptInModal({ count, providerLabel, onConfirm, onDecline }: {
  count: number;
  providerLabel: string;
  onConfirm: () => void;
  onDecline: () => void;
}) {
  const n = count === 1 ? '1 Contact' : `${count} Contacts`;
  const ghostBtn = {
    height: 32, padding: '0 16px', borderRadius: 6, display: 'inline-flex', alignItems: 'center',
    justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12,
    fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif",
    transition: 'all .15s',
  } as const;
  const toPrimary = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; };
  const fromPrimary = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 170px))' }} onClick={onDecline}>
      <div style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'visible', fontFamily: "'Open Sans',sans-serif" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: 'var(--primary)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0' }}>
          <Ic name="Sync" size={15} style={{ color: '#fff' }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Sync Contacts</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onDecline}><Ic name="X" size={15} /></div>
        </div>
        <div style={{ padding: '20px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', letterSpacing: '.3px', marginBottom: 12 }}>Add {n} to {providerLabel}?</div>
          <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>
            Velocity will add your CRM contacts to your {providerLabel} contacts so the two stay in sync from now on.
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>
            Your existing {providerLabel} contacts are never changed. You can turn this on later anytime from Sync Now.
          </div>
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <button style={ghostBtn} onMouseEnter={toPrimary} onMouseLeave={fromPrimary} onClick={onDecline}>Not Now</button>
          <button
            style={{ height: 32, padding: '0 16px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--primary)', background: 'var(--primary)', fontSize: 12, fontWeight: 600, color: '#fff', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.filter = 'brightness(0.92)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.filter = 'none'; }}
            onClick={onConfirm}
          >Sync Contacts</button>
        </div>
      </div>
    </div>
  );
}
