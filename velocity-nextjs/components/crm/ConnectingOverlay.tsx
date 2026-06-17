"use client";
// ConnectingOverlay — a branded "handoff" screen shown while the provider's
// OAuth popup (Google / Microsoft) is open, gated on the provider store's
// `connecting`. We CANNOT style or wrap Google's own sign-in window — it's
// served from accounts.google.com and blocks framing (X-Frame-Options) by
// design. This overlay simply keeps OUR app from looking frozen behind that
// popup: a dimmed, branded "Complete sign-in in the {provider} window…" card
// that clears the instant connect() resolves (success OR cancel).
import { useEffect, useState } from 'react';
import type { ProviderKey } from '@/components/crm/ConnectProviderModal';

const GoogleLogo = (
  <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
);
const MsLogo = (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><rect fill="#F25022" x="1" y="1" width="21" height="21" /><rect fill="#7FBA00" x="26" y="1" width="21" height="21" /><rect fill="#00A4EF" x="1" y="26" width="21" height="21" /><rect fill="#FFB900" x="26" y="26" width="21" height="21" /></svg>
);

export default function ConnectingOverlay({ provider }: { provider: ProviderKey }) {
  const isMs = provider === 'microsoft365';
  const label = isMs ? 'Microsoft 365' : 'Google';
  // The "check your pop-up blocker" hint only matters if it's taking a while —
  // show it after a few seconds so it doesn't read as an error up front.
  const [showHint, setShowHint] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShowHint(true), 4000); return () => clearTimeout(t); }, []);
  return (
    <div role="status" aria-live="polite" style={{ position: 'fixed', inset: 0, zIndex: 1500, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(8,12,20,.55)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)', animation: 'v-fade-in .2s ease-out', fontFamily: "'Open Sans',sans-serif" }}>
      <div style={{ width: 360, maxWidth: 'calc(100vw - 32px)', background: 'linear-gradient(180deg,#152038,#0f172a)', border: '1px solid #2d3a55', borderRadius: 14, boxShadow: '0 24px 70px rgba(0,0,0,.45)', padding: '30px 28px 26px', textAlign: 'center', position: 'relative', overflow: 'hidden', animation: 'velSyncToastIn .28s ease' }}>
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(circle at 25% 25%,rgba(90,82,224,.18),transparent 45%),radial-gradient(circle at 80% 85%,rgba(244,189,88,.10),transparent 40%)', pointerEvents: 'none' }} />
        {/* Provider logo (white disc) inside a rotating indigo arc. */}
        <div style={{ position: 'relative', width: 64, height: 64, margin: '0 auto 18px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="64" height="64" viewBox="0 0 64 64" style={{ position: 'absolute', inset: 0, animation: 'velSpin 1s linear infinite' }} aria-hidden="true">
            <circle cx="32" cy="32" r="29" fill="none" stroke="#2d3a55" strokeWidth="3" />
            <circle cx="32" cy="32" r="29" fill="none" stroke="#5a52e0" strokeWidth="3" strokeLinecap="round" strokeDasharray="48 134" />
          </svg>
          <span style={{ position: 'relative', width: 38, height: 38, borderRadius: '50%', background: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,.25)' }}>{isMs ? MsLogo : GoogleLogo}</span>
        </div>
        <div style={{ position: 'relative', fontSize: 15, fontWeight: 700, color: '#fff', letterSpacing: '.2px', marginBottom: 8 }}>Connecting to {label}</div>
        <div style={{ position: 'relative', fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>Complete sign-in in the {label} window.</div>
        <div style={{ position: 'relative', fontSize: 11, color: '#7c8aa3', lineHeight: 1.5, marginTop: 12, height: 16, opacity: showHint ? 1 : 0, transition: 'opacity .3s ease' }}>If no window opened, check your pop-up blocker.</div>
      </div>
    </div>
  );
}
