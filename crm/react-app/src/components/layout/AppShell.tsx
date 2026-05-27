import { useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import ConnectModal from '@/components/connect/ConnectModal'
import UsersModal   from '@/components/admin/UsersModal'

const navItems = [
  { to: '/',         label: 'Dashboard', icon: '⊞' },
  { to: '/contacts', label: 'Contacts',  icon: '👥' },
  { to: '/leads',    label: 'Leads',     icon: '📋' },
  { to: '/inbox',    label: 'Inbox',     icon: '✉️' },
  { to: '/listings', label: 'Listings',  icon: '🏠' },
  { to: '/calendar', label: 'Calendar',  icon: '📅' },
  { to: '/social',   label: 'Social',    icon: '📣' },
]

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?'
}

export default function AppShell() {
  const user    = useAuthStore((s) => s.user)
  const logout  = useAuthStore((s) => s.logout)
  const navigate = useNavigate()

  const [menuOpen,        setMenuOpen]        = useState(false)
  const [showConnect,     setShowConnect]     = useState(false)
  const [showUsers,       setShowUsers]       = useState(false)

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
    <div className="flex h-screen w-full overflow-hidden">
      {/* Sidebar */}
      <aside className="flex flex-col w-56 shrink-0 bg-brand-dark border-r border-white/10">
        <div className="flex items-center gap-2 px-5 h-14 border-b border-white/10">
          <span className="text-white font-semibold text-sm tracking-wide">Velocity CRM</span>
        </div>

        <nav className="flex-1 py-3 px-2 space-y-0.5">
          {navItems.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                  isActive
                    ? 'bg-white/15 text-white font-medium'
                    : 'text-white/60 hover:text-white hover:bg-white/10'
                }`
              }
            >
              <span className="text-base leading-none">{icon}</span>
              {label}
            </NavLink>
          ))}
        </nav>

        {/* User footer */}
        <div className="px-3 py-3 border-t border-white/10">
          <button
            className="flex items-center gap-2.5 w-full rounded-lg px-2 py-2 hover:bg-white/10 transition-colors text-left"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {/* Avatar — targeted by ConnectModal's fly animation */}
            <span
              data-velocity-avatar
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary/20 text-primary text-xs font-bold shrink-0 border border-primary/30"
            >
              {ini}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-white/80 text-xs font-medium truncate">{user?.name}</p>
              <p className="text-white/40 text-2xs truncate">{user?.email}</p>
            </div>
            <svg
              width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth="2" strokeLinecap="round"
              style={{ transform: menuOpen ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform .2s', flexShrink: 0 }}
            >
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>

          {menuOpen && (
            <div className="mt-1 mx-1 rounded-lg bg-white/10 border border-white/10 overflow-hidden text-xs">
              <button
                className="flex items-center gap-2 w-full px-3 py-2 text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                onClick={() => { setMenuOpen(false); setShowConnect(true) }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                </svg>
                Connect Provider
              </button>
              {user?.role === 'admin' && (
                <button
                  className="flex items-center gap-2 w-full px-3 py-2 text-white/70 hover:bg-white/10 hover:text-white transition-colors border-t border-white/10"
                  onClick={() => { setMenuOpen(false); setShowUsers(true) }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                  </svg>
                  Users
                </button>
              )}
              <button
                className="flex items-center gap-2 w-full px-3 py-2 text-white/70 hover:bg-white/10 hover:text-white transition-colors border-t border-white/10"
                onClick={handleLogout}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
                </svg>
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </main>

      {/* Modals */}
      {showConnect && (
        <ConnectModal
          onClose={() => setShowConnect(false)}
          onConnect={handleConnect}
        />
      )}
      {showUsers && (
        <UsersModal onClose={() => setShowUsers(false)} />
      )}
    </div>
  )
}
