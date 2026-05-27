import { useState, useMemo, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { socialApi } from '@/api/socialClient'
import { portfolioApi } from '@/api/portfolioClient'
import { useQuery, useQueryClient } from '@tanstack/react-query'

// ── Types ────────────────────────────────────────────────────────────────────

interface InboxThread {
  id: string           // contactId
  contactId: string
  contactName: string
  contactEmail: string | null
  latestType: 'Email' | 'Text' | 'Chat'
  latestMessage: string
  latestAt: string
  unreadCount: number
  read: boolean
}

interface Activity {
  id: string
  contactId: string
  type: 'Email' | 'Text' | 'Chat' | 'Call' | 'Meeting' | 'Tour' | 'Task'
  subtype: string | null
  direction: 'inbound' | 'outbound' | null
  subject: string | null
  message: string | null
  scheduledAt: string | null
  completedAt: string | null
  createdAt: string
}

// ── Hooks ─────────────────────────────────────────────────────────────────────

const READ_KEY = 'velocity:inbox-last-opened'

function loadReadMap(): Record<string, Record<string, string>> {
  try {
    const raw = JSON.parse(localStorage.getItem(READ_KEY) ?? '{}') as Record<string, unknown>
    const out: Record<string, Record<string, string>> = {}
    for (const cid in raw) {
      const v = raw[cid]
      out[cid] = typeof v === 'string' ? { _c: v } : (v as Record<string, string> ?? {})
    }
    return out
  } catch { return {} }
}

function saveReadMap(map: Record<string, Record<string, string>>) {
  try { localStorage.setItem(READ_KEY, JSON.stringify(map)) } catch {}
}

function useInboxThreads() {
  return useQuery({
    queryKey: ['inbox-threads'],
    queryFn: () => socialApi.get<InboxThread[]>('/inbox?limit=100'),
    refetchInterval: 30_000,
  })
}

function useContactActivities(contactId: string | null) {
  return useQuery({
    queryKey: ['inbox-activities', contactId],
    queryFn: () => socialApi.get<Activity[]>(`/activities?contactId=${contactId}&limit=200`),
    enabled: !!contactId,
  })
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtRelative(iso: string) {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const now = new Date()
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  const yest = new Date(now); yest.setDate(now.getDate() - 1)
  if (d.toDateString() === yest.toDateString()) return 'Yesterday'
  const days = Math.floor((now.getTime() - d.getTime()) / 86400000)
  if (days < 7) return d.toLocaleDateString('en-US', { weekday: 'short' })
  if (d.getFullYear() === now.getFullYear())
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function fmtFull(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function isInbound(a: Activity) {
  return a.subtype === 'Received' || (a.type === 'Chat' && a.direction === 'inbound')
}
function isOutbound(a: Activity) {
  return a.subtype === 'Sent' || (a.type === 'Chat' && a.direction === 'outbound')
}

const CHANNEL_ICON: Record<string, string> = { Email: '✉️', Text: '💬', Chat: '🌐' }

// ── Component ─────────────────────────────────────────────────────────────────

export default function InboxPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const { data: threads = [], isLoading } = useInboxThreads()

  const [readMap, setReadMap] = useState(loadReadMap)
  const [search, setSearch] = useState('')
  const [channelFilter, setChannelFilter] = useState<'all' | 'email' | 'text' | 'chat' | 'unread'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedThread, setSelectedThread] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [accountId, setAccountId] = useState<string | null>(null)
  const accountCacheRef = useRef(new Map<string, string | null>())
  const msgScrollRef = useRef<HTMLDivElement>(null)

  function markRead(cid: string, threadKey?: string) {
    setReadMap((prev) => {
      const cur = prev[cid] ?? {}
      const now = new Date().toISOString()
      const next = { ...prev, [cid]: threadKey ? { ...cur, [threadKey]: now } : { ...cur, _c: now } }
      saveReadMap(next)
      return next
    })
    qc.invalidateQueries({ queryKey: ['inbox-threads'] })
  }

  function lastOpenedFor(cid: string, threadKey?: string) {
    const e = readMap[cid]
    if (!e) return null
    if (threadKey && e[threadKey]) return e[threadKey]
    return e._c ?? null
  }

  // Compute unread state locally from readMap (overrides server read flag)
  const enrichedThreads = useMemo(() => threads.map((t) => {
    const lastOpened = lastOpenedFor(t.contactId)
    const unread = t.unreadCount > 0 && (!lastOpened || t.latestAt > lastOpened)
    return { ...t, unread }
  }), [threads, readMap])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return enrichedThreads
      .filter((t) => {
        if (channelFilter === 'email'  && t.latestType !== 'Email') return false
        if (channelFilter === 'text'   && t.latestType !== 'Text')  return false
        if (channelFilter === 'chat'   && t.latestType !== 'Chat')  return false
        if (channelFilter === 'unread' && !t.unread)                return false
        if (q && !t.contactName.toLowerCase().includes(q) && !t.latestMessage.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => {
        if (a.unread && !b.unread) return -1
        if (!a.unread && b.unread) return 1
        return b.latestAt.localeCompare(a.latestAt)
      })
  }, [enrichedThreads, search, channelFilter])

  const counts = useMemo(() => ({
    all:    enrichedThreads.length,
    email:  enrichedThreads.filter((t) => t.latestType === 'Email').length,
    text:   enrichedThreads.filter((t) => t.latestType === 'Text').length,
    chat:   enrichedThreads.filter((t) => t.latestType === 'Chat').length,
    unread: enrichedThreads.filter((t) => t.unread).length,
  }), [enrichedThreads])

  // Auto-select first thread
  useEffect(() => {
    if (!filtered.length) { setSelectedId(null); return }
    if (!selectedId || !filtered.find((t) => t.contactId === selectedId)) {
      setSelectedId(filtered[0].contactId)
      markRead(filtered[0].contactId)
    }
  }, [filtered.map((t) => t.contactId).join(',')])

  const activeThread = useMemo(() =>
    filtered.find((t) => t.contactId === selectedId) ?? null,
    [filtered, selectedId])

  // Fetch activities when a thread is selected
  const { data: activities = [] } = useContactActivities(selectedId)

  const messages = useMemo(() =>
    activities.filter((a) => a.type === 'Email' || a.type === 'Text' || a.type === 'Chat'),
    [activities])

  // Chat sub-threads (per listing + direct)
  const chatThreads = useMemo(() => {
    if (!activeThread || activeThread.latestType !== 'Chat') return []
    const map = new Map<string, { key: string; lastDt: string; lastInboundDt: string }>()
    for (const m of messages) {
      if (m.type !== 'Chat') continue
      const key = m.subtype ?? 'Direct message'
      const dt = m.scheduledAt ?? m.createdAt
      if (!map.has(key)) map.set(key, { key, lastDt: dt, lastInboundDt: isInbound(m) ? dt : '' })
      else {
        const e = map.get(key)!
        if (dt > e.lastDt) e.lastDt = dt
        if (isInbound(m) && dt > (e.lastInboundDt ?? '')) e.lastInboundDt = dt
      }
    }
    const sorted = [...map.values()].sort((a, b) => b.lastDt.localeCompare(a.lastDt))
    const direct = sorted.find((t) => t.key === 'Direct message')
    const rest   = sorted.filter((t) => t.key !== 'Direct message')
    return direct ? [direct, ...rest] : rest
  }, [messages, activeThread])

  // Auto-select chat thread
  useEffect(() => {
    if (!chatThreads.length) { setSelectedThread(null); return }
    const direct = chatThreads.find((t) => t.key === 'Direct message')
    const pick   = direct ? direct.key : chatThreads[0].key
    setSelectedThread(pick)
    if (selectedId) markRead(selectedId, pick)
  }, [selectedId, chatThreads.length])

  const visibleMessages = useMemo(() => {
    if (!selectedThread || activeThread?.latestType !== 'Chat') return messages
    return messages.filter((m) => m.type === 'Chat' && (m.subtype ?? 'Direct message') === selectedThread)
  }, [messages, selectedThread, activeThread])

  // Scroll to bottom on thread change or new messages
  useEffect(() => {
    const el = msgScrollRef.current
    if (!el) return
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight })
  }, [selectedId, selectedThread, visibleMessages.length])

  // Resolve portfolio accountId for reply
  useEffect(() => {
    setReplyText(''); setSendError(null)
    if (!activeThread?.contactEmail) { setAccountId(null); return }
    const email = activeThread.contactEmail.trim().toLowerCase()
    const cache = accountCacheRef.current
    if (cache.has(email)) { setAccountId(cache.get(email) ?? null); return }
    setAccountId(null)
    portfolioApi.get<{ data: { accountId: string; primaryUserEmail: string }[] }>('/accounts/by-agent')
      .then((r) => {
        const match = (r?.data ?? []).find(
          (row) => (row.primaryUserEmail ?? '').trim().toLowerCase() === email
        )
        const id = match?.accountId ?? null
        cache.set(email, id)
        setAccountId(id)
      })
      .catch(() => { cache.set(email, null) })
  }, [activeThread?.contactId])

  async function sendReply() {
    if (!replyText.trim() || !accountId || !activeThread) return
    setSending(true); setSendError(null)
    const listingId = selectedThread === 'Direct message' ? null : (selectedThread ?? null)
    try {
      await portfolioApi.post('/listing-messages', {
        accountId, listingId, body: replyText.trim(),
      })
      setReplyText('')
      markRead(activeThread.contactId)
      qc.invalidateQueries({ queryKey: ['inbox-activities', activeThread.contactId] })
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : String(err))
    } finally {
      setSending(false)
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Top toolbar */}
      <div className="flex items-center gap-3 px-7 py-5 shrink-0">
        <div className="relative">
          <input
            className="input pl-8 w-64 text-xs"
            placeholder="Search by contact or message…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs">🔍</span>
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs">✕</button>
          )}
        </div>
        <div className="flex gap-1.5">
          {(['all', 'unread', 'email', 'text', 'chat'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setChannelFilter(f)}
              className={`px-3 h-7 rounded-md text-2xs font-semibold border transition-colors capitalize ${
                channelFilter === f
                  ? 'bg-primary text-white border-primary'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/50'
              }`}
            >
              {f} <span className="opacity-70">{counts[f]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Two-pane layout */}
      <div className="flex flex-1 min-h-0 gap-7 px-7 pb-7">

        {/* LEFT: thread list */}
        <div className="flex flex-col w-80 shrink-0 rounded-lg overflow-hidden shadow-sm border border-gray-200">
          <div className="bg-brand-dark text-white/90 px-4 py-2.5 text-2xs font-semibold uppercase tracking-wider shrink-0">
            Conversations · {filtered.length}
          </div>
          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="p-8 text-center text-xs text-gray-400">Loading…</div>
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-400">
                {search ? 'No conversations match your search' : channelFilter === 'unread' ? 'All caught up' : 'No conversations yet'}
              </div>
            ) : filtered.map((t) => {
              const sel = selectedId === t.contactId
              return (
                <div
                  key={t.contactId}
                  onClick={() => { setSelectedId(t.contactId); markRead(t.contactId) }}
                  className={`flex gap-2.5 px-4 py-3 cursor-pointer border-b border-gray-50 transition-colors border-l-2 ${
                    sel ? 'bg-indigo-50/70 border-l-primary' : 'border-l-transparent hover:bg-gray-50/70'
                  }`}
                >
                  {/* Avatar + unread badge */}
                  <div className="relative shrink-0">
                    <div className="w-9 h-9 rounded-full bg-indigo-100 text-primary flex items-center justify-center text-xs font-bold">
                      {initialsOf(t.contactName)}
                    </div>
                    {t.unread && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-3.5 rounded-full bg-primary text-white text-2xs font-bold flex items-center justify-center px-0.5 border-2 border-white">
                        {t.unreadCount}
                      </span>
                    )}
                  </div>
                  {/* Name + preview */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2 mb-0.5">
                      <span className={`text-xs truncate ${t.unread ? 'font-bold text-brand-navy' : 'font-semibold text-gray-700'}`}>{t.contactName}</span>
                      <span className={`text-2xs shrink-0 ${t.unread ? 'text-primary font-bold' : 'text-gray-400'}`}>{fmtRelative(t.latestAt)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-2xs text-gray-500 truncate">
                      <span>{CHANNEL_ICON[t.latestType]}</span>
                      <span className={`truncate ${t.unread ? 'font-medium text-gray-700' : ''}`}>{t.latestMessage}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* RIGHT: conversation */}
        <div className="flex-1 flex flex-col rounded-lg overflow-hidden shadow-sm border border-gray-200">
          {activeThread ? (
            <>
              {/* Header */}
              <div className="bg-brand-dark text-white/90 px-4 py-2.5 flex items-center gap-3 shrink-0">
                <div className="w-7 h-7 rounded-full bg-white/15 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initialsOf(activeThread.contactName)}
                </div>
                <span className="text-2xs font-semibold uppercase tracking-wider truncate flex-1">{activeThread.contactName}</span>
                <span className="text-2xs text-white/50">·</span>
                <span className="text-2xs text-white/50">{visibleMessages.length} messages</span>
                <button
                  onClick={() => navigate(`/contacts/${activeThread.contactId}`)}
                  className="ml-2 px-3 py-1 rounded text-2xs font-semibold uppercase tracking-wider bg-white/10 border border-white/20 hover:bg-white/20 transition-colors"
                >
                  Open Contact
                </button>
              </div>

              {/* Chat thread switcher */}
              {chatThreads.length > 0 && (
                <div className="flex items-center gap-2 px-4 py-2 bg-indigo-50/70 border-b border-indigo-100 overflow-x-auto shrink-0">
                  <span className="text-2xs font-bold text-primary uppercase tracking-wider shrink-0 mr-1">Thread</span>
                  {chatThreads.map((ct) => {
                    const on = selectedThread === ct.key
                    const label = ct.key === 'Direct message' ? 'Direct' : ct.key.slice(0, 30)
                    const hasUnread = !on && !!ct.lastInboundDt && ct.lastInboundDt > (lastOpenedFor(selectedId!, ct.key) ?? '')
                    return (
                      <div key={ct.key} className="relative shrink-0">
                        <button
                          onClick={() => { setSelectedThread(ct.key); if (selectedId) markRead(selectedId, ct.key) }}
                          className={`px-2.5 py-1 rounded text-2xs font-semibold border transition-colors truncate max-w-48 ${
                            on ? 'bg-primary text-white border-primary' : 'bg-white text-primary border-indigo-200 hover:border-primary'
                          }`}
                        >
                          {label}
                        </button>
                        {hasUnread && (
                          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-500 border border-indigo-50" />
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Messages */}
              <div
                ref={msgScrollRef}
                className="flex-1 overflow-y-auto p-6 flex flex-col gap-4 bg-gray-50/50"
              >
                {[...visibleMessages].reverse().map((m, i) => {
                  const sent = isOutbound(m)
                  const dt = m.scheduledAt ?? m.completedAt ?? m.createdAt
                  return (
                    <div key={m.id ?? i} className={`flex gap-2 max-w-full ${sent ? 'justify-end' : 'justify-start'}`}>
                      {!sent && (
                        <div className="w-7 h-7 rounded-full bg-indigo-100 text-primary text-2xs font-bold flex items-center justify-center shrink-0 self-end">
                          {initialsOf(activeThread.contactName)}
                        </div>
                      )}
                      <div className={`flex flex-col gap-1 max-w-[70%] ${sent ? 'items-end' : 'items-start'}`}>
                        <div className={`px-4 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap break-words ${
                          sent
                            ? 'bg-primary text-white rounded-br-sm shadow-sm'
                            : 'bg-white text-gray-800 border border-gray-100 rounded-bl-sm shadow-sm'
                        }`}>
                          {m.message ?? '(no content)'}
                        </div>
                        <div className="flex items-center gap-1.5 px-1 text-2xs text-gray-400">
                          <span>{CHANNEL_ICON[m.type]}</span>
                          <span>{fmtFull(dt)}</span>
                        </div>
                      </div>
                      {sent && (
                        <div className="w-7 h-7 rounded-full bg-primary text-white text-2xs font-bold flex items-center justify-center shrink-0 self-end">
                          Me
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* Reply composer */}
              <div className="shrink-0 px-5 py-4 border-t border-gray-100 bg-white">
                {sendError && <p className="text-2xs text-red-500 mb-2">Couldn't send: {sendError}</p>}
                {activeThread.latestType !== 'Chat' && (
                  <p className="text-2xs text-gray-400 mb-2">Reply available on chat threads only.</p>
                )}
                <div className="flex items-center gap-3">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && replyText.trim() && accountId && !sending) {
                        e.preventDefault(); sendReply()
                      }
                    }}
                    disabled={!accountId || activeThread.latestType !== 'Chat' || sending}
                    placeholder={
                      activeThread.latestType !== 'Chat' ? 'Chat reply only' :
                      accountId ? 'Type a reply…' : 'Loading account…'
                    }
                    className="input flex-1 text-xs"
                  />
                  <button
                    onClick={sendReply}
                    disabled={!replyText.trim() || !accountId || activeThread.latestType !== 'Chat' || sending}
                    className="btn-primary text-xs px-5 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {sending ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-400 gap-2 border border-gray-200 rounded-lg">
              <span className="text-4xl">✉️</span>
              <p className="text-sm">Select a conversation to view</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
