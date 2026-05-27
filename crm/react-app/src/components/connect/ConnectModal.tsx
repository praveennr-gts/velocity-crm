import { useState, useEffect } from 'react'

const HOW_ITEMS = [
  { label: 'Google → Velocity', desc: 'Google Contacts sync to Velocity for easy import.' },
  { label: 'Velocity → Google', desc: 'New Velocity contacts are added to Google.' },
  { label: 'Updates Sync', desc: 'Changes in either place automatically updates the other.' },
  { label: 'Safe Deletes', desc: 'Velocity optionally deletes in Google. Velocity data is persistent.' },
]

const GOOGLE_LOGO = (
  <svg width="32" height="32" viewBox="0 0 48 48">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </svg>
)

const MS_LOGO = (
  <svg width="32" height="32" viewBox="0 0 48 48">
    <rect fill="#F25022" x="1" y="1" width="21" height="21"/>
    <rect fill="#7FBA00" x="26" y="1" width="21" height="21"/>
    <rect fill="#00A4EF" x="1" y="26" width="21" height="21"/>
    <rect fill="#FFB900" x="26" y="26" width="21" height="21"/>
  </svg>
)

function ensureAvatarPulseStyles() {
  if (document.getElementById('velocity-avatar-pulse-styles')) return
  const style = document.createElement('style')
  style.id = 'velocity-avatar-pulse-styles'
  style.textContent = `
    .velocity-avatar-pulse-gold {
      animation: vel-text-gold 1.2s ease-in-out 1, vel-glow-gold 1.2s ease-in-out 1;
      border-radius: 50%;
    }
    .velocity-avatar-pulse-gold svg circle {
      animation: vel-stroke-gold 1.2s ease-in-out 1;
    }
    @keyframes vel-text-gold { 0%,100%{color:inherit} 50%{color:#f4bd58} }
    @keyframes vel-stroke-gold { 0%,100%{stroke:#ffffff;stroke-opacity:.25} 50%{stroke:#f4bd58;stroke-opacity:1} }
    @keyframes vel-glow-gold {
      0%,100%{box-shadow:0 0 0 0 rgba(244,189,88,0)}
      50%{box-shadow:0 0 18px 6px rgba(244,189,88,.55),0 0 36px 10px rgba(244,189,88,.18)}
    }
  `
  document.head.appendChild(style)
}

interface ConnectModalProps {
  onClose: () => void
  onConnect: (provider: 'gmail' | 'microsoft365') => void
  onIntentionalConnect?: () => void
}

export default function ConnectModal({ onClose, onConnect, onIntentionalConnect }: ConnectModalProps) {
  const [howOpen, setHowOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [closing, setClosing] = useState(false)
  const [flight, setFlight] = useState<{ tx: number; ty: number } | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 280)
    return () => clearTimeout(t)
  }, [])

  function handleClose() {
    if (closing) return
    try {
      const modalEl  = document.querySelector('[data-connect-modal]')
      const avatarEl = document.querySelector('[data-velocity-avatar] svg')
                    || document.querySelector('[data-velocity-avatar]')
      if (modalEl && avatarEl) {
        const mr = modalEl.getBoundingClientRect()
        const ar = avatarEl.getBoundingClientRect()
        setFlight({
          tx: (ar.left + ar.width  / 2) - (mr.left + mr.width  / 2),
          ty: (ar.top  + ar.height / 2) - (mr.top  + mr.height / 2),
        })
      }
    } catch {}
    setClosing(true)
    setTimeout(() => {
      try {
        ensureAvatarPulseStyles()
        const el = document.querySelector('[data-velocity-avatar]')
        if (el) {
          el.classList.add('velocity-avatar-pulse-gold')
          setTimeout(() => el.classList.remove('velocity-avatar-pulse-gold'), 1200)
        }
      } catch {}
    }, 560)
    setTimeout(onClose, 580)
  }

  function handleProviderClick(key: 'gmail' | 'microsoft365') {
    onClose()
    if (onIntentionalConnect) onIntentionalConnect()
    try { localStorage.setItem('syncIntroShown', '1') } catch {}
    onConnect(key)
  }

  const backdropOpacity = closing ? 0 : mounted ? 1 : 0
  const backdropTrans   = closing ? 'opacity .5s ease-in' : 'opacity .45s ease-out'

  let modalTransform: string
  if (closing && flight) {
    modalTransform = `translate(${flight.tx}px, ${flight.ty}px) scale(0.06)`
  } else if (closing) {
    modalTransform = 'scale(0.06)'
  } else if (mounted) {
    modalTransform = 'scale(1) translateY(0)'
  } else {
    modalTransform = 'scale(.94) translateY(-12px)'
  }

  const modalOpacity = closing ? 0 : mounted ? 1 : 0
  const modalTrans   = closing
    ? 'transform .55s cubic-bezier(.4,0,.2,1), opacity .5s ease-in'
    : 'transform .55s cubic-bezier(.2,.9,.3,1.05), opacity .45s ease-out'

  const providers: { key: 'gmail' | 'microsoft365'; label: string; sub: string; logo: React.ReactNode }[] = [
    { key: 'gmail',         label: 'Google',        sub: 'Gmail & Workspace',    logo: GOOGLE_LOGO },
    { key: 'microsoft365',  label: 'Microsoft 365', sub: 'Outlook & Office 365', logo: MS_LOGO },
  ]

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 1400, padding: 16, paddingTop: 'max(60px, calc(50vh - 220px))', opacity: backdropOpacity, transition: backdropTrans }}
      onClick={handleClose}
    >
      <div
        data-connect-modal="1"
        style={{ borderRadius: 12, width: '100%', maxWidth: 540, boxShadow: '0 20px 60px rgba(0,0,0,.2)', display: 'flex', flexDirection: 'column', transform: modalTransform, opacity: modalOpacity, transition: modalTrans, transformOrigin: 'center center', pointerEvents: closing ? 'none' : 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ background: '#5a52e0', padding: '16px 18px', display: 'flex', alignItems: 'center', borderTopLeftRadius: 12, borderTopRightRadius: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Connect Provider</span>
          <button
            style={{ marginLeft: 'auto', background: 'transparent', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)' }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent' }}
            onClick={handleClose}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '32px 0 0', background: '#0f172a', borderBottomLeftRadius: 12, borderBottomRightRadius: 12, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(90,82,224,.18), transparent 45%), radial-gradient(circle at 85% 80%, rgba(244,189,88,.10), transparent 40%)', pointerEvents: 'none' }} />

          <div style={{ position: 'relative', margin: '0 0 22px', textAlign: 'center' }}>
            <span style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5, letterSpacing: '.2px' }}>Select Provider to Sync Contacts, Email & Calendar</span>
          </div>

          <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, padding: '0 45px' }}>
            {providers.map((pv) => (
              <div
                key={pv.key}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '22px 16px', borderRadius: 10, border: '1px solid #2d3a55', background: 'linear-gradient(180deg,#1c2740,#152038)', cursor: 'pointer', transition: 'border-color .2s' }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = '#5a52e0' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = '#2d3a55' }}
                onClick={() => handleProviderClick(pv.key)}
              >
                {pv.logo}
                <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{pv.label}</div>
                <div style={{ fontSize: 10, color: '#94a3b8' }}>{pv.sub}</div>
              </div>
            ))}
          </div>

          {/* How Sync Works toggle */}
          <div style={{ position: 'relative', marginTop: 32, textAlign: 'center' }}>
            <button
              onClick={() => setHowOpen((o) => !o)}
              style={{ background: 'transparent', border: 'none', color: howOpen ? '#F4BD58' : '#64748b', fontSize: 10.5, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 6, transition: 'color .15s' }}
              onMouseEnter={(e) => { if (!howOpen) e.currentTarget.style.color = '#94a3b8' }}
              onMouseLeave={(e) => { if (!howOpen) e.currentTarget.style.color = '#64748b' }}
            >
              How Sync Works
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: howOpen ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform .25s' }}>
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>
          </div>

          {/* How Sync Works panel */}
          {howOpen && (
            <div style={{ position: 'relative', padding: '18px 18px', margin: '8px 45px 45px', background: 'rgba(30,41,59,.6)', border: '1px solid #2d3a55', borderRadius: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                {HOW_ITEMS.map((item) => (
                  <div key={item.label} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ flexShrink: 0, marginTop: 2, color: '#F4BD58', display: 'flex' }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    </div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>
                      <div style={{ fontWeight: 700, color: '#F4BD58', marginBottom: 2 }}>{item.label}</div>
                      <div style={{ color: '#cbd5e1' }}>{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {!howOpen && <div style={{ height: 45 }} />}
        </div>
      </div>
    </div>
  )
}
