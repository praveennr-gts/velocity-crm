import { useState, useRef, useEffect } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import ConnectModal from '@/components/connect/ConnectModal'
import UsersModal   from '@/components/admin/UsersModal'

const navItems = [
  { to: '/',         label: 'Dashboard' },
  { to: '/contacts', label: 'Contacts'  },
  { to: '/leads',    label: 'Leads'     },
  { to: '/inbox',    label: 'Inbox'     },
  { to: '/listings', label: 'Listings'  },
  { to: '/calendar', label: 'Calendar'  },
  { to: '/social',   label: 'Social'    },
]

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?'
}

const ddItemStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 8,
  padding: '10px 18px', fontSize: 12, fontWeight: 500,
  color: '#b0b8c8', cursor: 'pointer', transition: 'all .12s',
  borderBottom: '1px solid rgba(255,255,255,.14)',
  background: 'transparent', border: 'none', width: '100%',
  textAlign: 'left', fontFamily: 'inherit',
}

export default function AppShell() {
  const user     = useAuthStore((s) => s.user)
  const logout   = useAuthStore((s) => s.logout)
  const navigate = useNavigate()

  const [avatarOpen,  setAvatarOpen]  = useState(false)
  const [showConnect, setShowConnect] = useState(false)
  const [showUsers,   setShowUsers]   = useState(false)
  const avatarRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!avatarOpen) return
    function handler(e: MouseEvent) {
      if (avatarRef.current && !avatarRef.current.contains(e.target as Node)) {
        setAvatarOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [avatarOpen])

  function handleLogout() {
    logout()
    navigate('/login')
  }

  function handleConnect(provider: 'gmail' | 'microsoft365') {
    const url = new URL(
      `/social/oauth/${provider === 'gmail' ? 'google' : 'microsoft'}/start`,
      window.location.origin,
    )
    url.searchParams.set('return_to', window.location.href)
    if (user?.orgId) url.searchParams.set('org_id', user.orgId)
    if (user?.id)    url.searchParams.set('agent_id', user.id)
    const w = 520, h = 640
    const left = Math.round(window.screenX + (window.outerWidth  - w) / 2)
    const top  = Math.round(window.screenY + (window.outerHeight - h) / 2)
    window.open(url.toString(), 'velocity-sync-oauth',
      `popup=yes,width=${w},height=${h},left=${left},top=${top}`)
  }

  const ini = initials(user?.name ?? '')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100%', overflow: 'hidden' }}>

      {/* ── Top navigation bar ─────────────────────────────────────────── */}
      <header style={{
        background: '#000', height: 85, flexShrink: 0,
        padding: '0 32px', display: 'flex', alignItems: 'center',
        position: 'relative',
      }}>

        {/* Logo */}
        <div style={{
          position: 'absolute', left: 32, top: '50%', transform: 'translateY(-50%)',
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <img src="/gabriels_logowhite.png" alt="Gabriels" style={{ height: 30, flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 20, fontWeight: 300, color: '#fff', letterSpacing: 3, textTransform: 'uppercase', lineHeight: 1 }}>
              Velocity
            </div>
            <div style={{ fontSize: 8.5, fontWeight: 600, color: '#8899aa', letterSpacing: '1.8px', textTransform: 'uppercase', marginTop: 3 }}>
              CRM
            </div>
          </div>
        </div>

        {/* Centered nav items */}
        <nav style={{ display: 'flex', alignItems: 'center', margin: '0 auto' }}>
          {navItems.map(({ to, label }) => (
            <NavLink key={to} to={to} end={to === '/'} style={{ textDecoration: 'none' }}>
              {({ isActive }) => (
                <NavItem label={label} isActive={isActive} />
              )}
            </NavLink>
          ))}
        </nav>

        {/* User avatar — right side */}
        <div ref={avatarRef} style={{ position: 'absolute', right: 38, top: '50%', transform: 'translateY(-50%)' }}>
          <button
            data-velocity-avatar
            onClick={() => setAvatarOpen((o) => !o)}
            style={{
              width: 48, height: 48, borderRadius: '50%',
              background: 'transparent', border: 'none',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 13, fontWeight: 600, cursor: 'pointer',
              color: avatarOpen ? '#F4BD58' : '#94a3b8',
              transition: 'color .15s', fontFamily: 'inherit',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#F4BD58' }}
            onMouseLeave={(e) => { if (!avatarOpen) e.currentTarget.style.color = '#94a3b8' }}
          >
            {ini}
          </button>

          {avatarOpen && (
            <div style={{
              position: 'absolute', right: 0, top: 'calc(100% + 6px)',
              background: 'rgba(15,20,30,.92)', backdropFilter: 'blur(12px)',
              borderRadius: '0 0 6px 6px',
              boxShadow: '0 14px 36px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.12), inset 0 1px 0 rgba(255,255,255,.08)',
              minWidth: 200, zIndex: 200, overflow: 'hidden',
            }}>
              {/* User info header */}
              <div style={{ padding: '12px 18px', borderBottom: '1px solid rgba(255,255,255,.14)' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>{user?.name}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,.4)', marginTop: 2 }}>{user?.email}</div>
              </div>

              <button
                style={{ ...ddItemStyle, borderBottom: '1px solid rgba(255,255,255,.14)' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.1)'; e.currentTarget.style.color = '#fff' }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#b0b8c8' }}
                onClick={() => { setAvatarOpen(false); setShowConnect(true) }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                </svg>
                Connect Provider
              </button>

              {user?.role === 'admin' && (
                <button
                  style={{ ...ddItemStyle, borderBottom: '1px solid rgba(255,255,255,.14)' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.1)'; e.currentTarget.style.color = '#fff' }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#b0b8c8' }}
                  onClick={() => { setAvatarOpen(false); setShowUsers(true) }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                  </svg>
                  Users
                </button>
              )}

              <button
                style={{ ...ddItemStyle, borderBottom: 'none' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.1)'; e.currentTarget.style.color = '#fff' }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#b0b8c8' }}
                onClick={handleLogout}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/>
                  <line x1="21" y1="12" x2="9" y2="12"/>
                </svg>
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      {/* ── Main content ───────────────────────────────────────────────── */}
      <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <Outlet />
        </div>
      </main>

      {/* Modals */}
      {showConnect && (
        <ConnectModal onClose={() => setShowConnect(false)} onConnect={handleConnect} />
      )}
      {showUsers && (
        <UsersModal onClose={() => setShowUsers(false)} />
      )}
    </div>
  )
}

function NavItem({ label, isActive }: { label: string; isActive: boolean }) {
  const [hovered, setHovered] = useState(false)
  return (
    <span
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center',
        padding: '10px 18px', height: 85,
        fontSize: 11.5, fontWeight: 600,
        color: isActive || hovered ? '#fff' : '#9aa6b8',
        letterSpacing: '1px', textTransform: 'uppercase',
        cursor: 'pointer', userSelect: 'none',
        background: isActive || hovered ? 'rgba(255,255,255,.08)' : 'transparent',
        transition: 'all .15s',
        borderBottom: isActive ? '2px solid #5a52e0' : '2px solid transparent',
        boxSizing: 'border-box',
      }}
    >
      {label}
    </span>
  )
}
