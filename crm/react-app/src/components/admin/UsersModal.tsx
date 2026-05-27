import { useState, useEffect, useCallback } from 'react'
import { api } from '@/api/client'
import { useAuthStore } from '@/stores/auth'

interface Agent {
  id: string
  name: string | null
  email: string | null
}

interface UsersModalProps {
  onClose: () => void
}

function initials(str: string): string {
  return str
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?'
}

export default function UsersModal({ onClose }: UsersModalProps) {
  const currentUserId = useAuthStore((s) => s.user?.id)
  const [agents,    setAgents]    = useState<Agent[]>([])
  const [loading,   setLoading]   = useState(true)
  const [error,     setError]     = useState<string | null>(null)
  const [name,      setName]      = useState('')
  const [email,     setEmail]     = useState('')
  const [saving,    setSaving]    = useState(false)
  const [copiedId,  setCopiedId]  = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await api.get<Agent[]>('/agents')
      setAgents(r)
    } catch (e) {
      setError((e as Error).message ?? String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function handleAdd() {
    const n = name.trim()
    if (!n) return
    setSaving(true)
    setError(null)
    try {
      await api.post('/agents', { name: n, email: email.trim() || null })
      setName('')
      setEmail('')
      await load()
    } catch (e) {
      setError((e as Error).message ?? String(e))
    } finally {
      setSaving(false)
    }
  }

  function magicLinkFor(agent: Agent) {
    const { origin, pathname } = window.location
    return `${origin}${pathname}?as=${agent.id}`
  }

  async function copyLink(agent: Agent) {
    try {
      await navigator.clipboard.writeText(magicLinkFor(agent))
      setCopiedId(agent.id)
      setTimeout(() => setCopiedId(null), 1500)
    } catch {
      window.prompt('Copy this magic link:', magicLinkFor(agent))
    }
  }

  async function handleDelete(agent: Agent) {
    if (currentUserId === agent.id) {
      alert("You can't delete the agent you're currently signed in as.")
      return
    }
    if (!window.confirm(`Delete "${agent.name}"? This removes ALL of their contacts and activities.`)) return
    try {
      await api.delete(`/agents/${agent.id}`)
      await load()
    } catch (e) {
      setError((e as Error).message ?? String(e))
    }
  }

  function handleSwitch(agent: Agent) {
    // Persist new active agent via query-param redirect
    const { origin, pathname } = window.location
    window.location.href = `${origin}${pathname}?as=${agent.id}`
  }

  return (
    <div
      className="fixed inset-0 z-[1100] bg-black/40 flex items-start justify-center"
      style={{ paddingTop: 'max(40px, calc(50vh - 280px))' }}
      onClick={onClose}
    >
      <div
        className="w-[560px] max-w-[calc(100vw-32px)] bg-white rounded-xl shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: 'calc(100vh - 80px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ background: '#283345', padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
          </svg>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Users</span>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,.55)', marginLeft: 8 }}>Beta-tester management</span>
          <div style={{ flex: 1 }} />
          <button
            onClick={onClose}
            style={{ cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, background: 'transparent', border: 'none', transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)' }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent' }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-auto flex-1">
          {/* Add form */}
          <p className="text-2xs font-bold uppercase tracking-wider text-gray-400 mb-2">Add Tester</p>
          <div className="flex gap-2 mb-5">
            <input
              className="input flex-1 text-xs"
              placeholder="Name (e.g. Sarah Mitchell)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            />
            <input
              className="input flex-1 text-xs"
              placeholder="Email (optional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            />
            <button
              className="btn-primary text-xs"
              disabled={saving || !name.trim()}
              onClick={handleAdd}
            >
              {saving ? 'Adding…' : 'Add'}
            </button>
          </div>

          {error && (
            <div className="px-3 py-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 mb-4">
              {error}
            </div>
          )}

          <p className="text-2xs font-bold uppercase tracking-wider text-gray-400 mb-2">
            Testers · {agents.length}
          </p>

          {loading && (
            <div className="py-8 text-center text-xs text-gray-400">Loading…</div>
          )}
          {!loading && agents.length === 0 && (
            <div className="py-8 text-center text-xs text-gray-400">No agents yet. Add one above.</div>
          )}
          {!loading && agents.map((a) => {
            const isActive = currentUserId === a.id
            const ini = initials(a.name || a.email || '?')
            return (
              <div
                key={a.id}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg mb-1.5 border"
                style={{ background: isActive ? '#f5f3ff' : '#fff', borderColor: isActive ? '#d4d4e8' : '#e2e8f0' }}
              >
                <div
                  className="flex items-center justify-center rounded-full text-xs font-bold shrink-0"
                  style={{ width: 32, height: 32, background: '#ede9fe', color: '#5a52e0', border: isActive ? '2px solid #22c55e' : '1.5px solid transparent' }}
                >
                  {ini}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-brand-navy truncate">
                    {a.name || '(unnamed)'}
                    {isActive && <span className="ml-2 text-2xs font-bold text-green-500">YOU</span>}
                  </p>
                  {a.email && <p className="text-2xs text-gray-400 truncate">{a.email}</p>}
                </div>
                {!isActive && (
                  <button
                    className="btn-secondary text-2xs px-2.5 py-1 text-primary"
                    onClick={() => handleSwitch(a)}
                    title="Sign in as this user"
                  >
                    Switch
                  </button>
                )}
                <button
                  className="btn-secondary text-2xs px-2.5 py-1"
                  onClick={() => copyLink(a)}
                  title="Copy magic-link URL"
                >
                  {copiedId === a.id ? 'Copied!' : 'Copy Link'}
                </button>
                {!isActive && (
                  <button
                    className="btn-secondary text-2xs w-7 h-7 p-0 text-red-400 border-red-200 hover:border-red-400"
                    onClick={() => handleDelete(a)}
                    title="Delete tester"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
                    </svg>
                  </button>
                )}
              </div>
            )
          })}

          <div className="mt-4 px-3 py-2.5 bg-gray-50 border border-dashed border-gray-200 rounded-md text-2xs text-gray-400 leading-relaxed">
            <strong className="text-gray-600">How it works:</strong> Click <strong>Switch</strong> to sign in as that tester right here. Click <strong>Copy Link</strong> to send a URL to someone else — they click it once and the app remembers them on their browser. Deleting an agent also removes their contacts and activities.
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-100 bg-gray-50 px-5 py-3 flex justify-end">
          <button className="btn-secondary text-xs" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}
