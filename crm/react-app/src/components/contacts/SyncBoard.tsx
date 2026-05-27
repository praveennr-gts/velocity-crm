import { useState, useMemo, useRef, useLayoutEffect, useEffect } from 'react'
import type { Contact } from '@/types/contacts'

// ── Constants ─────────────────────────────────────────────────────────────────

const SYNC_COLS = ['General', 'Warm', 'Hot', 'Cold', 'Closed'] as const
type SyncCol = typeof SYNC_COLS[number]

const STATUS_COLORS: Record<string, string> = {
  General: '#64748b', Warm: '#f59e0b', Hot: '#ef4444', Cold: '#3b82f6', Closed: '#22c55e',
}

export const SYNC_MODES = [
  { key: 'detailed', label: 'Detailed',     icon: 'Edit',     desc: 'Drop & Edit' },
  { key: 'quick',    label: 'Quick',         icon: 'Timer',    desc: 'Set Type & Source' },
  { key: 'fast',     label: 'Instant',       icon: 'Bolt',     desc: 'Drop & Edit Later' },
  { key: 'bulk',     label: 'Batch Import',  icon: 'Database', desc: '' },
] as const

export type SyncMode = typeof SYNC_MODES[number]['key']

// ── Sync contact shape (from provider) ────────────────────────────────────────

export interface SyncContact {
  id: string
  name: string
  phone1?: string
  phone?: string
  company?: string
  updatedAt?: string
}

export interface DismissedContact extends SyncContact {}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface SyncBoardProps {
  contacts:           Contact[]
  syncContacts:       SyncContact[]
  dismissedContacts:  DismissedContact[]
  showDismissed:      boolean
  syncLoading:        boolean
  syncNextPage:       boolean
  syncSearch:         string
  syncApiSearching:   boolean
  mode:               SyncMode
  emailUser?:         { provider: 'gmail' | 'microsoft365' } | null
  draftSyncId?:       string | null

  onChangeStatus:     (contactId: string, status: string) => void
  onClickContact:     (contact: Contact) => void
  onImportSync:       (syncId: string, status: string, type: string, source: string, extra?: string[]) => Contact | null
  onCreateDraftImport:(syncId: string, status: string, type: string, source: string) => Contact | null
  onCommitDraftImport:(contactId: string) => void
  onCancelImport:     (contactId: string) => void
  onMarkPendingImport:(contactId: string) => void
  onUpdateImported:   (contactId: string, type: string, source: string) => void
  onDismissSync:      (syncId: string) => void
  onRestoreSync:      (syncId: string) => void
  onDeleteSync:       (syncId: string) => void
  onDeleteCrmContact: (contactId: string) => void
  onMergeSync:        (syncId: string, contactId: string) => void
  onToggleDismissed:  () => void
  onLoadMoreSync:     () => void
  onSyncSearchChange: (q: string) => void
  onModeReset:        () => void
  onOpenEditModal:    (contact: Contact, anchorY?: number) => void

  types:    string[]
  sources:  string[]

  seenSyncIdsRef?:      React.MutableRefObject<Set<string>>
  seenDismissedIdsRef?: React.MutableRefObject<Set<string>>
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function fmtSyncDate(iso?: string): string {
  if (!iso) return ''
  const d   = new Date(iso)
  const now = new Date()
  const sd  = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const sn  = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diff = Math.round((sn.getTime() - sd.getTime()) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`
}

function matchesSearch(c: SyncContact | Contact, q: string): boolean {
  const name    = ('name' in c ? c.name : '') ?? ''
  const company = ('company' in c ? c.company : '') ?? ''
  return name.toLowerCase().includes(q) || company.toLowerCase().includes(q)
}

function sortByName<T extends { name?: string | null }>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function SyncBoard({
  contacts, syncContacts, dismissedContacts, showDismissed,
  syncLoading, syncNextPage, syncSearch, syncApiSearching,
  mode, emailUser, draftSyncId,
  onChangeStatus, onClickContact: _onClickContact, onImportSync, onCreateDraftImport,
  onCommitDraftImport, onCancelImport, onMarkPendingImport, onUpdateImported,
  onDismissSync, onRestoreSync, onDeleteSync, onDeleteCrmContact,
  onMergeSync, onToggleDismissed, onLoadMoreSync, onSyncSearchChange: _onSyncSearchChange,
  onModeReset, onOpenEditModal, types, sources,
  seenSyncIdsRef, seenDismissedIdsRef,
}: SyncBoardProps) {

  // ── DnD state ──────────────────────────────────────────────────────────────
  const [draggingId, setDraggingId]     = useState<string | null>(null)
  const [dragFrom,   setDragFrom]       = useState<'sync' | 'crm' | null>(null)
  const [overCol,    setOverCol]        = useState<string | null>(null)
  const [justDropId, setJustDropId]     = useState<string | null>(null)
  const [mergeTargetId, setMergeTargetId] = useState<string | null>(null)
  const [lingerSyncId,  setLingerSyncId]  = useState<string | null>(null)

  // ── UI state ───────────────────────────────────────────────────────────────
  const [expanded,    setExpanded]    = useState<Record<string, boolean>>({})
  const [editingId,   setEditingId]   = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [delConfirm,  setDelConfirm]  = useState<SyncContact | null>(null)
  const [bulkOpen,    setBulkOpen]    = useState(false)
  const [dropPop,     setDropPop]     = useState<{ cid: string; col: string; x: number; y: number; initType: string; initSource: string } | null>(null)
  const [dpType,      setDpType]      = useState('Buyer')
  const [dpSource,    setDpSource]    = useState('')
  const [dpTypeOpen,  setDpTypeOpen]  = useState(false)
  const [dpSourceOpen,setDpSourceOpen]= useState(false)

  const importCardsRef = useRef<HTMLDivElement>(null)
  const [atBottom, setAtBottom] = useState(true)
  const dpRef       = useRef<HTMLDivElement>(null)
  const lastTypeRef = useRef('Buyer')
  const prevRectsRef = useRef<Record<string, DOMRect>>({})

  // ── Bulk auto-open ─────────────────────────────────────────────────────────
  useEffect(() => { if (mode === 'bulk') setBulkOpen(true) }, [mode])

  // ── Seen-card tracking ─────────────────────────────────────────────────────
  useEffect(() => {
    seenSyncIdsRef?.current && syncContacts.forEach((c) => seenSyncIdsRef!.current.add(c.id))
    seenDismissedIdsRef?.current && dismissedContacts.forEach((c) => seenDismissedIdsRef!.current.add(c.id))
  })

  // ── Bottom scroll detection ────────────────────────────────────────────────
  function checkAtBottom() {
    const el = importCardsRef.current
    if (!el) { setAtBottom(true); return }
    const has = el.scrollHeight > el.clientHeight + 1
    if (!has) { setAtBottom(true); return }
    setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 48)
  }
  useLayoutEffect(() => { checkAtBottom() }, [syncContacts, showDismissed, syncSearch, dismissedContacts])
  useEffect(() => {
    const el = importCardsRef.current
    if (!el) return
    el.addEventListener('scroll', checkAtBottom, { passive: true })
    return () => el.removeEventListener('scroll', checkAtBottom)
  }, [])

  // ── Drop popup keyboard / outside close ────────────────────────────────────
  useEffect(() => {
    if (!dropPop) return
    const h = (e: MouseEvent) => {
      if (dpRef.current && !dpRef.current.contains(e.target as Node)) {
        setDpTypeOpen(false); setDpSourceOpen(false)
      }
    }
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { const cid = dropPop.cid; setDropPop(null); setEditingId(null); flyCardBack(cid) }
    }
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [dropPop])

  // ── FLIP animation ─────────────────────────────────────────────────────────
  function capturePositions() {
    const cards = document.querySelectorAll('[data-card-id]')
    const r: Record<string, DOMRect> = {}
    cards.forEach((c) => { r[(c as HTMLElement).dataset.cardId!] = c.getBoundingClientRect() })
    prevRectsRef.current = r
  }

  useLayoutEffect(() => {
    const prev = prevRectsRef.current
    if (!Object.keys(prev).length) return
    const cards = document.querySelectorAll('[data-card-id]')
    cards.forEach((c) => {
      const id  = (c as HTMLElement).dataset.cardId!
      const old = prev[id]
      if (!old) return
      const nw = c.getBoundingClientRect()
      const dy = old.top - nw.top
      if (Math.abs(dy) < 2) return
      const el = c as HTMLElement
      el.style.transform  = `translateY(${dy}px)`
      el.style.transition = 'none'
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.style.transition = 'transform .35s ease'
        el.style.transform  = ''
      }))
    })
    prevRectsRef.current = {}
    const el = document.querySelector(`[data-card-id="${highlightId}"]`)
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 380)
  })

  // ── flyCardBack ────────────────────────────────────────────────────────────
  function flyCardBack(cid: string | null, opts?: { commit?: () => void; syncId?: string }) {
    const commit = opts?.commit ?? (() => { onCancelImport(cid ?? '') })
    if (!cid) { commit(); return }
    const src  = document.querySelector(`[data-card-id="${cid}"]`)
    const rail = document.querySelector('.sync-import-rail')
    if (!src || !rail) { commit(); return }

    const targetSyncId  = opts?.syncId ?? contacts.find((c) => c.id === cid)?.syncId ?? null
    const syncRow       = targetSyncId ? document.querySelector(`.sync-import-rail [data-card-id="${targetSyncId}"]`) : null
    const sr            = src.getBoundingClientRect()
    const rr            = rail.getBoundingClientRect()
    const tgt           = syncRow?.getBoundingClientRect() ?? null
    const targetX       = tgt ? tgt.left  : rr.left + 10
    const targetY       = tgt ? tgt.top   : rr.top  + 10
    const targetW       = tgt ? tgt.width : Math.max(60, rr.width - 20)

    const ghost = src.cloneNode(true) as HTMLElement
    ghost.style.cssText = `position:fixed;left:${sr.left}px;top:${sr.top}px;width:${sr.width}px;height:${sr.height}px;margin:0;z-index:999;pointer-events:none;transition:transform .38s cubic-bezier(.4,0,.2,1),box-shadow .38s ease;box-shadow:0 12px 28px rgba(15,23,32,.18);will-change:transform;transform-origin:top left`
    document.body.appendChild(ghost)

    if (targetSyncId) setLingerSyncId(targetSyncId)
    setEditingId(null)
    commit()

    const dx = targetX - sr.left
    const dy = targetY - sr.top
    const sx = targetW / sr.width
    requestAnimationFrame(() => requestAnimationFrame(() => {
      ghost.style.transform  = `translate(${dx}px,${dy}px) scale(${sx},1)`
      ghost.style.boxShadow  = '0 1px 2px rgba(15,23,32,.06)'
    }))

    let done = false
    const cleanup = () => {
      if (done) return
      done = true
      ghost.parentNode?.removeChild(ghost)
      setLingerSyncId(null)
    }
    ghost.addEventListener('transitionend', cleanup, { once: true })
    setTimeout(cleanup, 520)
  }

  // Expose flyCardBack for external use (edit modal cancel button)
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__crmFlyBack = flyCardBack
    return () => { delete (window as unknown as Record<string, unknown>).__crmFlyBack }
  })

  // ── Derived data ───────────────────────────────────────────────────────────
  const MIN_SEARCH = 3
  const hasSearch  = !!syncSearch && syncSearch.length >= MIN_SEARCH

  const syncImported = useMemo(() => contacts.filter((c) => (c as Contact & { fromSync?: boolean }).fromSync), [contacts])

  const grouped = useMemo(() => {
    const g: Record<string, Contact[]> = {}
    SYNC_COLS.forEach((s) => { g[s] = [] })
    syncImported.forEach((c) => {
      const st = c.status as SyncCol | null
      if (st && g[st]) g[st].push(c)
      else g['General'].push(c)
    })
    SYNC_COLS.forEach((s) => { g[s] = sortByName(g[s]) })
    return g
  }, [syncImported])

  const getColContacts = (col: string): Contact[] => {
    let list = grouped[col] ?? []
    if (hasSearch) { const q = syncSearch.toLowerCase(); list = list.filter((x) => matchesSearch(x, q)) }
    if (!editingId || !list.find((x) => x.id === editingId)) return list
    const card = list.find((x) => x.id === editingId)!
    return [card, ...list.filter((x) => x.id !== editingId)]
  }

  const filteredSync = useMemo(() => {
    if (!hasSearch) return syncContacts
    const q = syncSearch.toLowerCase()
    return syncContacts.filter((c) => matchesSearch(c, q))
  }, [syncContacts, syncSearch, hasSearch])

  const filteredDismissed = useMemo(() => {
    if (!hasSearch) return dismissedContacts
    const q = syncSearch.toLowerCase()
    return dismissedContacts.filter((c) => matchesSearch(c, q))
  }, [dismissedContacts, syncSearch, hasSearch])

  // ── Import tag ─────────────────────────────────────────────────────────────
  const today  = new Date()
  const importTagLabel = `Imported ${MONTHS[today.getMonth()]} ${today.getDate()}, ${today.getFullYear()}`

  // ── Drop handler ────────────────────────────────────────────────────────────
  function handleDrop(e: React.DragEvent, col: string) {
    e.preventDefault()
    setOverCol(null)
    if (!draggingId) return

    if (dragFrom === 'sync') {
      if (mode === 'detailed') {
        const defType = col === 'General' ? '' : lastTypeRef.current
        const nc = onCreateDraftImport(draggingId, col, defType, '')
        const colEl   = (e.currentTarget as HTMLElement).closest('.sync-col')
        const cardsEl = colEl?.querySelector('.kb-cards')
        const anchorY = cardsEl ? cardsEl.getBoundingClientRect().top : e.currentTarget.getBoundingClientRect().top
        setDraggingId(null); setDragFrom(null)
        if (nc) { setEditingId(nc.id); onMarkPendingImport(nc.id); setTimeout(() => { onOpenEditModal(nc, anchorY) }, 250) }
      } else if (mode === 'quick') {
        const defType = col === 'General' ? '' : lastTypeRef.current
        const nc = onCreateDraftImport(draggingId, col, defType, dpSource)
        if (!nc) { setDraggingId(null); setDragFrom(null); return }
        setEditingId(nc.id)
        const cardsEl = (e.currentTarget as HTMLElement).closest('.sync-col')?.querySelector('.kb-cards')
        const cardY   = cardsEl ? cardsEl.getBoundingClientRect().top : e.currentTarget.getBoundingClientRect().top
        setDropPop({ cid: nc.id, col, x: e.currentTarget.getBoundingClientRect().left + e.currentTarget.getBoundingClientRect().width / 2, y: cardY, initType: defType, initSource: dpSource })
        setDpTypeOpen(false); setDpSourceOpen(false)
        setDraggingId(null); setDragFrom(null)
      } else if (mode === 'fast') {
        const defType = col === 'General' ? '' : lastTypeRef.current
        const nc = onImportSync(draggingId, col, defType, '')
        if (nc) { capturePositions(); setHighlightId(nc.id); setTimeout(() => setHighlightId(null), 1500) }
        setDraggingId(null); setDragFrom(null)
      }
    } else {
      onChangeStatus(draggingId, col)
      setJustDropId(draggingId)
      setDraggingId(null); setDragFrom(null)
      setTimeout(() => setJustDropId(null), 1200)
    }
  }

  function doBulkImport() {
    filteredSync.forEach((c) => { onImportSync(c.id, '', '', '', [importTagLabel]) })
  }

  function finishEdit(cid: string) {
    capturePositions()
    setEditingId(null); setDropPop(null)
    setHighlightId(cid)
    setTimeout(() => setHighlightId(null), 1500)
  }

  const providerName = emailUser
    ? (emailUser.provider === 'gmail' ? 'Google' : 'Microsoft 365')
    : 'Provider'

  const isFreshSync      = (id: string) => !seenSyncIdsRef?.current?.has(id)
  const isFreshDismissed = (id: string) => !seenDismissedIdsRef?.current?.has(id)

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex gap-3 h-full overflow-x-auto p-4 pb-6 items-start">

      {/* ── Bulk Import Modal ─────────────────────────────────────────────── */}
      {bulkOpen && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-[300]" onClick={() => { setBulkOpen(false); onModeReset() }}>
          <div className="bg-white rounded-xl w-[420px] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div style={{ background: '#5a52e0' }} className="px-5 py-3.5 flex items-center gap-2 rounded-t-xl">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>
              </svg>
              <span className="text-xs font-bold text-white uppercase tracking-wider">Batch Import</span>
              <button onClick={() => { setBulkOpen(false); onModeReset() }} className="ml-auto flex text-white/70 hover:text-white border-none bg-transparent cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="p-6 bg-gray-50">
              <div className="text-center mb-4">
                <p className="text-xs font-bold text-primary mb-2">Import {filteredSync.length} Contact{filteredSync.length !== 1 ? 's' : ''}</p>
                <p className="text-xs text-gray-500 leading-relaxed">Contacts will be Imported with No Status, Type or Source</p>
              </div>
              <div className="bg-indigo-50 border border-indigo-100 rounded-lg p-4 text-center">
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-indigo-700 mb-2">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                  {importTagLabel}
                </div>
                <p className="text-2xs text-indigo-600 leading-relaxed">
                  All contacts will be assigned this Tag<br/>so you can easily filter and update them later.
                </p>
              </div>
            </div>
            <div className="border-t border-gray-100 bg-gray-50 h-[60px] flex items-center justify-center rounded-b-xl">
              <button
                disabled={filteredSync.length === 0}
                className="h-8 w-24 text-2xs font-semibold uppercase tracking-wider border rounded-md transition-all disabled:opacity-40"
                style={{ background: '#f8f9fb', borderColor: '#b0b8c4', color: '#a0a8b8' }}
                onMouseEnter={(e) => { if (filteredSync.length > 0) { Object.assign((e.target as HTMLElement).style, { background: '#5a52e0', color: '#fff', borderColor: '#5a52e0' }) } }}
                onMouseLeave={(e) => { Object.assign((e.target as HTMLElement).style, { background: '#f8f9fb', color: '#a0a8b8', borderColor: '#b0b8c4' }) }}
                onClick={() => { doBulkImport(); setBulkOpen(false); onModeReset() }}
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Left Rail: Synced / Dismissed ──────────────────────────────────── */}
      <div
        className="sync-import-rail flex flex-col shrink-0 rounded-xl border bg-white"
        style={{ width: 200, minHeight: 200, ...(showDismissed ? { background: '#fffbeb', borderColor: '#fde68a' } : {}) }}
      >
        {/* Rail header */}
        <div className="flex items-center gap-1.5 px-3 py-2.5 border-b" style={showDismissed ? { background: '#fef3c7', borderColor: '#fde68a' } : { borderColor: '#f0f0f6' }}>
          <span style={{ color: showDismissed ? '#f59e0b' : '#8b5cf6', display: 'flex' }}>
            {showDismissed ? (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
            )}
          </span>
          <span className="text-xs font-semibold" style={{ color: showDismissed ? '#f59e0b' : '#8b5cf6' }}>
            {showDismissed ? 'Dismissed' : 'Synced'}
          </span>
          <span className="text-2xs ml-auto" style={{ color: showDismissed ? '#d97706' : '#a78bfa' }}>
            {showDismissed ? filteredDismissed.length : filteredSync.length}
          </span>
        </div>

        <div className="kb-cards flex-1 overflow-y-auto p-2 space-y-1" ref={importCardsRef}>
          {showDismissed ? (
            filteredDismissed.length === 0 ? (
              <p className="text-center text-2xs py-6 font-medium" style={{ color: syncSearch ? '#c4b5fd' : '#f59e0b' }}>
                {syncSearch ? 'No Matches' : 'No Dismissed Contacts'}
              </p>
            ) : filteredDismissed.map((c) => (
              <div
                key={c.id}
                data-card-id={c.id}
                className={`p-2 rounded-lg border border-amber-100 bg-amber-50 transition-all ${isFreshDismissed(c.id) ? 'animate-slide-in' : ''}`}
              >
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <p className="text-xs font-semibold text-brand-navy truncate flex-1">{c.name}</p>
                  {c.updatedAt && <span className="text-2xs text-gray-400 shrink-0">{fmtSyncDate(c.updatedAt)}</span>}
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <p className="text-2xs text-gray-400 truncate flex-1">{c.phone1 || c.phone || ''}</p>
                  <button title="Restore" onClick={() => onRestoreSync(c.id)} className="text-violet-400 hover:text-violet-600 shrink-0">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.51"/></svg>
                  </button>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <p className="text-2xs text-gray-400 truncate flex-1">{c.company || ''}</p>
                  <button title="Delete from provider" onClick={() => setDelConfirm(c)} className="text-gray-400 hover:text-red-400 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                  </button>
                </div>
              </div>
            ))
          ) : (
            syncLoading && syncContacts.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-2xs text-violet-400 mb-2">Syncing Contacts...</p>
                <div className="w-5 h-5 border-2 border-violet-200 border-t-transparent rounded-full animate-spin mx-auto" />
              </div>
            ) : filteredSync.length === 0 ? (
              <p className="text-center text-2xs py-6 font-medium text-violet-400">
                {syncSearch ? (syncApiSearching ? 'Searching...' : 'No Matches') : 'All Contacts Synced'}
              </p>
            ) : filteredSync.map((c) => {
              const isDragging    = draggingId === c.id
              const isPending     = draftSyncId === c.id || lingerSyncId === c.id
              return (
                <div
                  key={c.id}
                  data-card-id={c.id}
                  draggable
                  className={`p-2 rounded-lg border cursor-grab transition-all select-none ${
                    isFreshSync(c.id) ? 'animate-slide-in' : ''
                  } ${isDragging ? 'opacity-40' : ''} ${isPending ? 'opacity-50 border-dashed' : 'border-violet-100 bg-violet-50'}`}
                  onDragStart={(e) => { setDraggingId(c.id); setDragFrom('sync'); e.dataTransfer.setData('text/plain', c.id) }}
                  onDragEnd={() => { setDraggingId(null); setDragFrom(null); setOverCol(null) }}
                >
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <p className="text-xs font-semibold text-brand-navy truncate flex-1">{c.name}</p>
                    {c.updatedAt && <span className="text-2xs text-gray-400 shrink-0">{fmtSyncDate(c.updatedAt)}</span>}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <p className="text-2xs text-gray-400 truncate flex-1">{c.phone1 || c.phone || ''}</p>
                    <button title="Dismiss" onClick={() => onDismissSync(c.id)} className="text-gray-400 hover:text-gray-600 shrink-0">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <p className="text-2xs text-gray-400 truncate flex-1">{c.company || ''}</p>
                    <button title="Delete from provider" onClick={() => setDelConfirm(c)} className="text-gray-400 hover:text-red-400 shrink-0">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                    </button>
                  </div>
                </div>
              )
            })
          )}

          {!showDismissed && syncLoading && syncContacts.length > 0 && (
            <div className="py-2 text-center">
              <div className="w-4 h-4 border-2 border-violet-200 border-t-transparent rounded-full animate-spin mx-auto" />
            </div>
          )}
        </div>

        {!showDismissed && syncNextPage && !syncLoading && (
          <button
            onClick={onLoadMoreSync}
            className="w-full py-2 text-violet-400 hover:text-violet-600 flex items-center justify-center border-t border-violet-100 transition-all"
            style={{ opacity: atBottom ? 1 : 0, pointerEvents: atBottom ? 'auto' : 'none', transition: 'opacity .25s' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
        )}

        {/* Dismissed toggle */}
        <button
          onClick={onToggleDismissed}
          className="mx-2 mb-2 py-1.5 rounded-md text-2xs font-semibold transition-colors"
          style={{ color: showDismissed ? '#8b5cf6' : '#94a3b8', background: showDismissed ? '#f5f3ff' : 'transparent' }}
        >
          {showDismissed ? '← Back to Synced' : `Dismissed (${filteredDismissed.length})`}
        </button>
      </div>

      {/* ── CRM Status Columns ─────────────────────────────────────────────── */}
      {SYNC_COLS.map((col) => {
        const all  = getColContacts(col)
        const isEx = expanded[col]
        const vis  = isEx ? all : all.slice(0, 15)
        const more = all.length > 15 && !isEx
        const cc   = STATUS_COLORS[col] ?? '#8b5cf6'
        const isGeneral = col === 'General'

        return (
          <div key={col} className="sync-col flex flex-col shrink-0 rounded-xl border border-gray-100 bg-white" style={{ width: 200 }}>
            <div className="flex items-center gap-1.5 px-3 py-2.5 border-b border-gray-100">
              {isGeneral ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                </svg>
              ) : (
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: cc }} />
              )}
              <span className="text-xs font-semibold" style={{ color: isGeneral ? '#64748b' : '#334155' }}>
                {isGeneral ? 'Contacts' : col}
              </span>
              <span className="text-2xs text-gray-400 ml-auto">{all.length}</span>
            </div>

            {/* Drop zone placeholder */}
            {!(editingId && all.find((x) => x.id === editingId)) && (
              <div
                onDragOver={(e) => { e.preventDefault(); setOverCol(col) }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol(null) }}
                onDrop={(e) => handleDrop(e, col)}
                className="mx-2.5 mt-2.5 mb-1.5 rounded-md flex items-center justify-center text-2xs shrink-0 transition-all"
                style={{
                  minHeight: 60,
                  border: `1.5px dashed ${overCol === col ? cc : '#d4d4e8'}`,
                  color: overCol === col ? cc : '#b0b8c8',
                  background: overCol === col ? `${cc}0a` : 'transparent',
                }}
              >
                Drag & Drop{col === 'Closed' ? ' Closed Clients' : col === 'General' ? ' Other Contacts' : ` ${col} Clients`}
              </div>
            )}

            {/* Cards */}
            <div
              className="kb-cards flex-1 overflow-y-auto px-2 pb-2 space-y-1"
              style={editingId && all.find((x) => x.id === editingId) ? { paddingTop: 10 } : undefined}
              onDragOver={(e) => { e.preventDefault(); setOverCol(col) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol(null) }}
              onDrop={(e) => handleDrop(e, col)}
            >
              {vis.map((c) => {
                const isDragging  = draggingId === c.id
                const justLanded  = justDropId === c.id
                const isEditing   = editingId  === c.id
                const isHighlight = highlightId === c.id
                const isMergeTarget = mergeTargetId === c.id && dragFrom === 'sync'
                const displayName = c.displayAs === 'company' && c.company ? c.company : c.name

                return (
                  <div
                    key={c.id}
                    data-card-id={c.id}
                    draggable
                    className={`p-2.5 rounded-lg border cursor-grab transition-all select-none ${
                      isDragging    ? 'opacity-40 scale-95' :
                      isEditing     ? 'border-primary/40 shadow-md' :
                      justLanded    ? 'ring-2 ring-primary/30' :
                      isHighlight   ? 'ring-2 ring-green-300' :
                      isMergeTarget ? 'ring-2 ring-violet-400 border-violet-300' :
                      'border-gray-100'
                    }`}
                    style={{ background: '#fff', '--kb-col': cc } as React.CSSProperties}
                    onDragStart={(e) => { setDraggingId(c.id); setDragFrom('crm'); e.dataTransfer.setData('text/plain', c.id) }}
                    onDragEnd={() => { setDraggingId(null); setDragFrom(null); setOverCol(null); setMergeTargetId(null) }}
                    onDragOver={dragFrom === 'sync' ? (e) => { e.preventDefault(); e.stopPropagation(); setMergeTargetId(c.id); setOverCol(null) } : undefined}
                    onDragLeave={dragFrom === 'sync' ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setMergeTargetId(null) } : undefined}
                    onDrop={dragFrom === 'sync' ? (e) => { e.preventDefault(); e.stopPropagation(); setOverCol(null); setMergeTargetId(null); if (draggingId) { onMergeSync(draggingId, c.id); setDraggingId(null); setDragFrom(null) } } : undefined}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-xs font-semibold text-brand-navy truncate flex-1 cursor-pointer" onClick={(e) => { e.stopPropagation(); onOpenEditModal(c) }}>
                        {displayName}
                      </p>
                      <button className="text-gray-300 hover:text-primary shrink-0 transition-colors" onClick={(e) => { e.stopPropagation(); onOpenEditModal(c) }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 min-w-0">
                      <p className="text-2xs text-gray-400 truncate flex-1">{c.phone1 || ''}</p>
                      <button className="text-gray-300 hover:text-red-400 shrink-0 transition-colors" onClick={(e) => { e.stopPropagation(); onDeleteCrmContact(c.id) }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <div className="flex flex-wrap gap-0.5 flex-1 min-w-0">
                        {c.types.slice(0, 2).map((t) => (
                          <span key={t} className="badge badge-inactive">{t}</span>
                        ))}
                      </div>
                      {c.source && <span className="text-2xs shrink-0" style={{ color: cc }}>{c.source}</span>}
                    </div>
                  </div>
                )
              })}

              {more && (
                <button
                  className="w-full py-1.5 text-2xs font-semibold text-primary hover:underline"
                  onClick={() => setExpanded((p) => ({ ...p, [col]: true }))}
                >
                  Show {all.length - 15} more
                </button>
              )}
            </div>
          </div>
        )
      })}

      {/* ── Delete from Provider Modal ──────────────────────────────────────── */}
      {delConfirm && (
        <div className="fixed inset-0 z-[1200] flex items-start justify-center bg-black/35" style={{ paddingTop: 'max(16px, calc(50vh - 180px))' }} onClick={() => setDelConfirm(null)}>
          <div className="w-[400px] bg-white rounded-xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-4 py-3 rounded-t-xl" style={{ background: '#ef4444' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>
              <span className="text-xs font-bold text-white uppercase tracking-wider">Delete from {providerName}</span>
              <button onClick={() => setDelConfirm(null)} className="ml-auto text-white/70 hover:text-white border-none bg-transparent cursor-pointer flex">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="px-6 py-5 text-center">
              <p className="text-xs font-bold text-red-500 mb-3">{delConfirm.name}</p>
              <p className="text-xs text-gray-500 leading-relaxed mb-2">Permanently Delete this Contact from {providerName}?</p>
              <p className="text-2xs text-gray-400 italic">This Cannot Be Undone</p>
            </div>
            <div className="border-t border-gray-100 bg-gray-50 h-[60px] flex items-center justify-center gap-3 rounded-b-xl">
              {[
                { label: 'No',  fn: () => setDelConfirm(null), hover: '#5a52e0' },
                { label: 'Yes', fn: () => { onDeleteSync(delConfirm.id); setDelConfirm(null) }, hover: '#ef4444' },
              ].map(({ label, fn, hover }) => (
                <button
                  key={label}
                  className="h-8 w-[72px] rounded-md text-xs font-semibold border"
                  style={{ background: '#fff', borderColor: '#d5d9e2', color: '#a0a8b8', transition: 'all .15s' }}
                  onMouseEnter={(e) => { Object.assign((e.target as HTMLElement).style, { background: hover, color: '#fff', borderColor: hover }) }}
                  onMouseLeave={(e) => { Object.assign((e.target as HTMLElement).style, { background: '#fff', color: '#a0a8b8', borderColor: '#d5d9e2' }) }}
                  onClick={fn}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Quick-mode drop popup ──────────────────────────────────────────── */}
      {dropPop && (
        <div
          ref={dpRef}
          className="fixed z-[200] rounded-xl overflow-visible"
          style={{ left: dropPop.x, top: dropPop.y, transform: 'translate(-50%,0)', background: '#fff', boxShadow: '0 12px 32px rgba(0,0,0,.18)', width: 220 }}
        >
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-t-xl" style={{ background: '#5a52e0' }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14"/></svg>
            <span className="text-2xs font-bold text-white uppercase tracking-wider">Settings</span>
            <button
              onClick={() => { const cid = dropPop.cid; setDropPop(null); setEditingId(null); flyCardBack(cid) }}
              className="ml-auto text-white/70 hover:text-white border-none bg-transparent cursor-pointer flex"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div className="p-3.5 flex flex-col gap-2.5">
            {/* Type */}
            <div className="relative">
              <p className="text-2xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Type</p>
              <button
                className="w-full px-2.5 py-1.5 text-xs border rounded flex items-center justify-between"
                style={{ borderColor: '#d4d4e8', background: dpTypeOpen ? '#f5f3ff' : '#fff', borderRadius: dpTypeOpen ? '5px 5px 0 0' : 5 }}
                onClick={() => { setDpTypeOpen(!dpTypeOpen); setDpSourceOpen(false) }}
              >
                <span>{dpType}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" style={{ transform: dpTypeOpen ? 'rotate(180deg)' : '', transition: 'transform .2s' }}><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              {dpTypeOpen && (
                <div className="absolute left-0 right-0 bg-white border border-t-0 rounded-b-md z-10 max-h-[170px] overflow-y-auto" style={{ borderColor: '#d4d4e8', boxShadow: '0 8px 20px rgba(0,0,0,.1)' }}>
                  {types.filter((t) => t !== dpType).map((t) => (
                    <div
                      key={t}
                      className="px-3 py-2 text-xs text-gray-500 cursor-pointer hover:bg-indigo-50 transition-colors"
                      onClick={() => { setDpType(t); lastTypeRef.current = t; setDpTypeOpen(false) }}
                    >
                      {t}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Source */}
            <div className="relative">
              <p className="text-2xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Source</p>
              <button
                className="w-full px-2.5 py-1.5 text-xs border rounded flex items-center justify-between"
                style={{ borderColor: '#d4d4e8', background: dpSourceOpen ? '#f5f3ff' : '#fff', borderRadius: dpSourceOpen ? '5px 5px 0 0' : 5, color: dpSource ? '#334155' : '#94a3b8' }}
                onClick={() => { setDpSourceOpen(!dpSourceOpen); setDpTypeOpen(false) }}
              >
                <span>{dpSource || 'Select'}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" style={{ transform: dpSourceOpen ? 'rotate(180deg)' : '', transition: 'transform .2s' }}><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              {dpSourceOpen && (
                <div className="absolute left-0 right-0 bg-white border border-t-0 rounded-b-md z-10 max-h-[170px] overflow-y-auto" style={{ borderColor: '#d4d4e8', boxShadow: '0 8px 20px rgba(0,0,0,.1)' }}>
                  {sources.filter((s) => s !== dpSource).map((s) => (
                    <div
                      key={s}
                      className="px-3 py-2 text-xs text-gray-500 cursor-pointer hover:bg-indigo-50 transition-colors"
                      onClick={() => { setDpSource(s); setDpSourceOpen(false) }}
                    >
                      {s}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="border-t border-gray-100 bg-gray-100 px-3.5 py-2.5 flex justify-center rounded-b-xl">
            <button
              className="h-7 px-6 text-2xs font-semibold uppercase tracking-wider border rounded-md transition-all"
              style={{ background: '#f8f9fb', borderColor: '#b0b8c4', color: '#a0a8b8' }}
              onMouseEnter={(e) => { Object.assign((e.target as HTMLElement).style, { background: '#5a52e0', color: '#fff', borderColor: '#5a52e0' }) }}
              onMouseLeave={(e) => { Object.assign((e.target as HTMLElement).style, { background: '#f8f9fb', color: '#a0a8b8', borderColor: '#b0b8c4' }) }}
              onClick={() => {
                if (dropPop.cid && (dpType !== dropPop.initType || dpSource !== dropPop.initSource)) {
                  onUpdateImported(dropPop.cid, dpType, dpSource)
                }
                onCommitDraftImport(dropPop.cid)
                finishEdit(dropPop.cid)
              }}
            >
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// Extend Contact type with sync-specific fields used in SyncBoard
declare module '@/types/contacts' {
  interface Contact {
    fromSync?: boolean
    syncId?:   string
  }
}
