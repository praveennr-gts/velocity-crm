// ConnectProviderModal — ported from crm/js/connect-modal.jsx.
//
// Premium connect modal: purple header, dark body, Google + Microsoft 365
// provider cards, and a collapsible "How Sync Works" panel. On dismiss
// (X / backdrop / Esc) the modal FLIES toward the top-right avatar and
// shrinks, then the avatar pulses gold (text + ring + glow) twice — so the
// user learns where to reopen it. Choosing a provider closes plainly (no
// flight — they're moving forward into the connect flow).
//
// The gold-pulse keyframes (.tn-user-pulse-gold + tn-user-*-gold) live in
// global.css. The avatar button in TopNav carries className "tn-user".

import { useEffect, useState } from 'react';
import { Ic } from '../Ic';

export type ProviderKey = 'gmail' | 'microsoft365';

interface ConnectProviderModalProps {
  onClose: () => void;
  onConnect: (provider: ProviderKey) => void;
}

const BC = '#5a52e0';

const PROVS: { key: ProviderKey; label: string; sub: string; logo: React.ReactNode }[] = [
  {
    key: 'gmail', label: 'Google', sub: 'Gmail & Workspace',
    logo: (
      <svg width="32" height="32" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
    ),
  },
  {
    key: 'microsoft365', label: 'Microsoft 365', sub: 'Outlook & Office 365',
    logo: (
      <svg width="32" height="32" viewBox="0 0 48 48"><rect fill="#F25022" x="1" y="1" width="21" height="21" /><rect fill="#7FBA00" x="26" y="1" width="21" height="21" /><rect fill="#00A4EF" x="1" y="26" width="21" height="21" /><rect fill="#FFB900" x="26" y="26" width="21" height="21" /></svg>
    ),
  },
];

export default function ConnectProviderModal({ onClose, onConnect }: ConnectProviderModalProps) {
  const [howOpen, setHowOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const [flight, setFlight] = useState<{ tx: number; ty: number } | null>(null);

  // Settle for a beat, then ease the modal in (deliberate, not snappy).
  useEffect(() => { const t = setTimeout(() => setMounted(true), 280); return () => clearTimeout(t); }, []);

  // Dismiss → fly toward the avatar + shrink, then gold-pulse the avatar,
  // then unmount. Provider-choose uses a plain onClose() (no flight).
  const handleClose = () => {
    if (closing) return;
    try {
      const modalEl = document.querySelector("[data-tour='connect-modal']");
      const avatarEl = document.querySelector('.tn-user svg') || document.querySelector('.tn-user');
      if (modalEl && avatarEl) {
        const mr = modalEl.getBoundingClientRect();
        const ar = avatarEl.getBoundingClientRect();
        const fromCx = mr.left + mr.width / 2;
        const fromCy = mr.top + mr.height / 2;
        const toCx = ar.left + ar.width / 2;
        const toCy = ar.top + ar.height / 2;
        setFlight({ tx: toCx - fromCx, ty: toCy - fromCy });
      }
    } catch { /* fall through to plain close */ }
    setClosing(true);
    // Pulse the avatar gold once the flight lands (~560ms in).
    setTimeout(() => {
      try {
        const avatar = document.querySelector('.tn-user');
        if (avatar) {
          avatar.classList.add('tn-user-pulse-gold');
          setTimeout(() => avatar.classList.remove('tn-user-pulse-gold'), 1200);
        }
      } catch { /* noop */ }
    }, 560);
    setTimeout(onClose, 580);
  };

  // Esc closes (with flight).
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); handleClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  const backdropOpacity = closing ? 0 : (mounted ? 1 : 0);
  const backdropTrans = closing ? 'opacity .5s ease-in' : 'opacity .45s ease-out';
  let modalTransform: string;
  if (closing && flight) modalTransform = `translate(${flight.tx}px, ${flight.ty}px) scale(0.06)`;
  else if (closing) modalTransform = 'scale(0.06)';
  else if (mounted) modalTransform = 'scale(1) translateY(0)';
  else modalTransform = 'scale(.94) translateY(-12px)';
  const modalOpacity = closing ? 0 : (mounted ? 1 : 0);
  const modalTrans = closing
    ? 'transform .55s cubic-bezier(.4,0,.2,1), opacity .5s ease-in'
    : 'transform .55s cubic-bezier(.2,.9,.3,1.05), opacity .45s ease-out';

  return (
    <div data-tour="connect-modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 1400, padding: 16, paddingTop: 'max(60px, calc(50vh - 220px))', opacity: backdropOpacity, transition: backdropTrans }} onClick={handleClose}>
      <div data-tour="connect-modal" style={{ borderRadius: 12, width: '100%', maxWidth: 540, boxShadow: '0 20px 60px rgba(0,0,0,.2)', display: 'flex', flexDirection: 'column', transform: modalTransform, opacity: modalOpacity, transition: modalTrans, transformOrigin: 'center center', pointerEvents: closing ? 'none' : 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: BC, padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0, WebkitFontSmoothing: 'antialiased', borderTopLeftRadius: 12, borderTopRightRadius: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ic name="Globe" size={18} style={{ color: '#fff' }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Connect Provider</span>
          </div>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={handleClose}>
            <Ic name="X" size={15} />
          </div>
        </div>
        <div style={{ padding: '32px 0 0', background: '#0f172a', borderBottomLeftRadius: 12, borderBottomRightRadius: 12, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(90,82,224,.18), transparent 45%), radial-gradient(circle at 85% 80%, rgba(244,189,88,.10), transparent 40%)', pointerEvents: 'none' }} />
          <div style={{ position: 'relative', margin: '0 0 22px', textAlign: 'center' }}>
            <span style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5, letterSpacing: '.2px' }}>Select Provider to Sync Contacts, Email &amp; Calendar</span>
          </div>
          <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, padding: '0 45px' }}>
            {PROVS.map((pv) => (
              <div key={pv.key} className="prov-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '22px 16px', borderRadius: 10, border: '1px solid #2d3a55', background: 'linear-gradient(180deg,#1c2740,#152038)', cursor: 'pointer' }} onClick={() => { onClose(); onConnect(pv.key); }}>
                {pv.logo}
                <div className="pv-name" style={{ fontSize: 13, fontWeight: 700, color: '#fff', transition: 'color .25s' }}>{pv.label}</div>
                <div style={{ fontSize: 10, color: '#94a3b8' }}>{pv.sub}</div>
              </div>
            ))}
          </div>
          <div style={{ position: 'relative', marginTop: 32, textAlign: 'center' }}>
            <button onClick={() => setHowOpen((o) => !o)} style={{ background: 'transparent', border: 'none', color: howOpen ? '#F4BD58' : '#64748b', fontSize: 10.5, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 6, transition: 'color .15s' }} onMouseEnter={(e) => { if (!howOpen) e.currentTarget.style.color = '#94a3b8'; }} onMouseLeave={(e) => { if (!howOpen) e.currentTarget.style.color = '#64748b'; }}>
              How Sync Works <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: howOpen ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform .25s' }}><polyline points="6 9 12 15 18 9" /></svg>
            </button>
          </div>
          <div className={'howit-panel ' + (howOpen ? 'open' : 'closed')} style={{ position: 'relative', padding: '18px 18px', margin: '8px 45px 45px', background: 'rgba(30,41,59,.6)', border: '1px solid #2d3a55', borderRadius: 10 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              {[
                { label: 'Provider → Velocity', desc: 'Your provider contacts sync to Velocity for easy import.' },
                { label: 'Velocity → Provider', desc: 'New Velocity contacts are added back to your provider.' },
                { label: 'Updates Sync', desc: 'Changes in either place automatically update the other.' },
                { label: 'Safe Deletes', desc: 'Velocity optionally deletes in your provider. Velocity data is persistent.' },
              ].map((b, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ flexShrink: 0, marginTop: 2, color: '#F4BD58', display: 'flex' }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg></div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.55, textAlign: 'left' }}>
                    <div style={{ fontWeight: 700, color: '#F4BD58', marginBottom: 2 }}>{b.label}</div>
                    <div style={{ color: '#cbd5e1' }}>{b.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
