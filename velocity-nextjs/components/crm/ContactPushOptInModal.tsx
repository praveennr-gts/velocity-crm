"use client";
// One-time confirmation before Velocity adds CRM contacts INTO the user's
// connected provider account (e.g. Google Contacts). Shown on first connect
// when there are contacts that would be created. "Sync Contacts" opts in
// (persisted; silent thereafter); "Not now" keeps sync one-way (provider → CRM)
// and is re-offered later via Sync Now. Mirrors how HubSpot/Salesforce confirm
// the first bulk write to a personal account.
import type { CSSProperties } from 'react';

export default function ContactPushOptInModal({ count, providerLabel, onConfirm, onDecline }: {
  count: number;
  providerLabel: string;
  onConfirm: () => void;
  onDecline: () => void;
}) {
  const overlay: CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(15,23,32,.55)', zIndex: 7000,
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Open Sans',sans-serif",
  };
  const card: CSSProperties = {
    background: '#fff', borderRadius: 12, padding: '22px 24px', width: 400, maxWidth: '90vw',
    boxShadow: '0 20px 60px rgba(0,0,0,.3)',
  };
  const btn: CSSProperties = { borderRadius: 8, padding: '9px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer', border: '1px solid transparent', fontFamily: 'inherit' };
  const n = count === 1 ? '1 contact' : `${count} contacts`;
  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-label={`Sync contacts to ${providerLabel}`}>
      <div style={card}>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#0f1720', marginBottom: 8 }}>
          Sync your contacts to {providerLabel}?
        </div>
        <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.55, marginBottom: 18 }}>
          Velocity will add <b>{n}</b> from your CRM to your {providerLabel} contacts so the two stay
          in sync from now on. Your existing {providerLabel} contacts are never changed by this.
          You can turn this on later anytime from <b>Sync Now</b>.
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onDecline} style={{ ...btn, background: '#fff', color: '#475569', borderColor: '#cbd5e1' }}>
            Not now
          </button>
          <button onClick={onConfirm} style={{ ...btn, background: '#5a52e0', color: '#fff' }}>
            Sync Contacts
          </button>
        </div>
      </div>
    </div>
  );
}
