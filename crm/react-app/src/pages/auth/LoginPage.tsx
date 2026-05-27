import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import { api } from '@/api/client'

interface LoginResponse {
  token: string
  user: { id: string; name: string; email: string; role: string; orgId: string }
}

// ── Left panel — brand + atmospheric background ───────────────────────────────

function LeftPanel() {
  return (
    <div
      className="hidden lg:flex flex-col relative overflow-hidden"
      style={{ width: '55%', background: '#060912', flexShrink: 0 }}
    >
      {/* Animated radial orbs */}
      <div
        className="animate-orb1 absolute rounded-full pointer-events-none"
        style={{
          width: 700, height: 700,
          top: -160, right: -220,
          background: 'radial-gradient(circle, rgba(90,82,224,0.18) 0%, transparent 65%)',
        }}
      />
      <div
        className="animate-orb2 absolute rounded-full pointer-events-none"
        style={{
          width: 600, height: 600,
          bottom: -180, left: -160,
          background: 'radial-gradient(circle, rgba(244,189,88,0.10) 0%, transparent 65%)',
        }}
      />
      <div
        className="animate-orb3 absolute rounded-full pointer-events-none"
        style={{
          width: 400, height: 400,
          top: '40%', left: '30%',
          background: 'radial-gradient(circle, rgba(90,82,224,0.10) 0%, transparent 65%)',
        }}
      />

      {/* Dot-grid overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.055) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />

      {/* Slow-rotating decorative ring */}
      <div
        className="animate-ring absolute pointer-events-none"
        style={{
          width: 520, height: 520,
          top: '50%', left: '50%',
          border: '1px solid rgba(255,255,255,0.055)',
          borderRadius: '50%',
        }}
      />
      <div
        className="animate-ring absolute pointer-events-none"
        style={{
          width: 340, height: 340,
          top: '50%', left: '50%',
          border: '1px solid rgba(90,82,224,0.12)',
          borderRadius: '50%',
          animationDirection: 'reverse',
          animationDuration: '38s',
        }}
      />

      {/* Content */}
      <div className="relative z-10 flex flex-col h-full px-14 py-12">

        {/* Logo */}
        <div className="flex items-center gap-3">
          <img src="/gabriels_logowhite.png" alt="Gabriels" style={{ height: 34 }} />
        </div>

        {/* Centre brand */}
        <div className="flex-1 flex flex-col justify-center">
          <p
            className="animate-fade-up"
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.22em',
              color: 'rgba(255,255,255,0.35)',
              textTransform: 'uppercase',
              marginBottom: 24,
            }}
          >
            Gabriels Technology Solutions
          </p>

          <h1
            className="animate-fade-up"
            style={{
              fontSize: 72,
              fontWeight: 200,
              lineHeight: 1,
              letterSpacing: '0.06em',
              color: '#ffffff',
              textTransform: 'uppercase',
              animationDelay: '0.08s',
            }}
          >
            Velocity
            <span style={{ color: '#F4BD58', display: 'block', fontSize: 36, fontWeight: 600, letterSpacing: '0.18em', marginTop: 6 }}>
              CRM
            </span>
          </h1>

          <p
            className="animate-fade-up"
            style={{
              marginTop: 28,
              fontSize: 14,
              color: 'rgba(255,255,255,0.38)',
              letterSpacing: '0.01em',
              lineHeight: 1.7,
              maxWidth: 340,
              animationDelay: '0.16s',
            }}
          >
            Intelligent contact management, AI-powered insights,
            and real-time sync — built for modern real estate teams.
          </p>
        </div>

        {/* Bottom chips */}
        <div className="animate-fade-up flex items-center gap-3 flex-wrap" style={{ animationDelay: '0.24s' }}>
          {['749K+ Contacts', 'AI-Powered Insights', 'Real-Time Sync'].map((label) => (
            <span
              key={label}
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.05em',
                color: 'rgba(255,255,255,0.45)',
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 20,
                padding: '5px 14px',
              }}
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Right panel — login form ──────────────────────────────────────────────────

export default function LoginPage() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)
  const login    = useAuthStore((s) => s.login)
  const navigate = useNavigate()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await api.post<LoginResponse>('/auth/login', { email, password })
      login({ ...res.user, token: res.token })
      navigate('/', { replace: true })
    } catch {
      setError('No account found for this email. Please check and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen w-full">
      <LeftPanel />

      {/* Right panel */}
      <div
        className="flex flex-col flex-1 items-center justify-center px-8 py-12"
        style={{ background: '#ffffff', minWidth: 0 }}
      >
        <div className="w-full" style={{ maxWidth: 380 }}>

          {/* Mobile-only logo */}
          <div className="flex lg:hidden items-center gap-2 mb-10">
            <img src="/gabriels_logowhite.png" alt="Gabriels" style={{ height: 28, filter: 'invert(1)' }} />
          </div>

          {/* Heading */}
          <div className="mb-8 animate-fade-up">
            <p
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: '0.2em',
                color: '#5a52e0',
                textTransform: 'uppercase',
                marginBottom: 12,
              }}
            >
              Velocity CRM
            </p>
            <h2
              style={{
                fontSize: 26,
                fontWeight: 700,
                color: '#1e3a5f',
                letterSpacing: '-0.01em',
                lineHeight: 1.2,
                marginBottom: 6,
              }}
            >
              Welcome back
            </h2>
            <p style={{ fontSize: 13, color: '#94a3b8' }}>
              Sign in to your account to continue
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="animate-fade-up" style={{ animationDelay: '0.08s' }}>

            {/* Email field */}
            <div style={{ marginBottom: 18 }}>
              <label
                htmlFor="email"
                style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 7 }}
              >
                Email address
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', display: 'flex' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                  </svg>
                </span>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gabriels.net"
                  style={{
                    width: '100%',
                    paddingLeft: 38,
                    paddingRight: 14,
                    paddingTop: 11,
                    paddingBottom: 11,
                    fontSize: 13,
                    color: '#1e3a5f',
                    background: '#f8f9fb',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: 8,
                    outline: 'none',
                    transition: 'border-color 0.15s, box-shadow 0.15s',
                    fontFamily: 'inherit',
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = '#5a52e0'
                    e.target.style.boxShadow = '0 0 0 3px rgba(90,82,224,0.12)'
                    e.target.style.background = '#fff'
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = '#e2e8f0'
                    e.target.style.boxShadow = 'none'
                    e.target.style.background = '#f8f9fb'
                  }}
                />
              </div>
            </div>

            {/* Password field */}
            <div style={{ marginBottom: 28 }}>
              <label
                htmlFor="password"
                style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 7 }}
              >
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', display: 'flex' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                </span>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    paddingLeft: 38,
                    paddingRight: 14,
                    paddingTop: 11,
                    paddingBottom: 11,
                    fontSize: 13,
                    color: '#1e3a5f',
                    background: '#f8f9fb',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: 8,
                    outline: 'none',
                    transition: 'border-color 0.15s, box-shadow 0.15s',
                    fontFamily: 'inherit',
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = '#5a52e0'
                    e.target.style.boxShadow = '0 0 0 3px rgba(90,82,224,0.12)'
                    e.target.style.background = '#fff'
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = '#e2e8f0'
                    e.target.style.boxShadow = 'none'
                    e.target.style.background = '#f8f9fb'
                  }}
                />
              </div>
            </div>

            {/* Error */}
            {error && (
              <div
                style={{
                  marginBottom: 18,
                  padding: '10px 14px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: 8,
                  fontSize: 12,
                  color: '#dc2626',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                  <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                height: 48,
                background: loading ? '#7c75f0' : '#5a52e0',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                transition: 'background 0.15s, transform 0.1s',
                fontFamily: 'inherit',
                boxShadow: loading ? 'none' : '0 4px 14px rgba(90,82,224,0.35)',
              }}
              onMouseEnter={(e) => { if (!loading) (e.currentTarget.style.background = '#4a43c9') }}
              onMouseLeave={(e) => { if (!loading) (e.currentTarget.style.background = '#5a52e0') }}
              onMouseDown={(e)  => { if (!loading) (e.currentTarget.style.transform = 'scale(0.98)') }}
              onMouseUp={(e)    => { (e.currentTarget.style.transform = 'scale(1)') }}
            >
              {loading ? (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'spin 0.75s linear infinite' }}>
                    <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                  </svg>
                  Signing in…
                </>
              ) : (
                <>
                  Sign In
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </>
              )}
            </button>
          </form>

          {/* Footer */}
          <p
            className="animate-fade-up"
            style={{ marginTop: 40, fontSize: 11, color: '#cbd5e1', textAlign: 'center', animationDelay: '0.16s' }}
          >
            © 2026 Gabriels Technology Solutions
          </p>
        </div>
      </div>
    </div>
  )
}
