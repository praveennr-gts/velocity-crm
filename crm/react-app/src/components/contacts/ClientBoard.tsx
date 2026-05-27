import { useState, useMemo } from 'react'
import type { Contact, ContactStatusDef } from '@/types/contacts'

const STATUS_COLORS: Record<string, string> = {
  hot:     '#ef4444',
  warm:    '#f59e0b',
  cold:    '#3b82f6',
  active:  '#22c55e',
  closed:  '#64748b',
  pending: '#a855f7',
}

function statusColor(status: string): string {
  return STATUS_COLORS[status.toLowerCase()] ?? '#8b5cf6'
}

const KB_SORTS = [
  { key: 'name',   label: 'Name',   dir: 'asc'  as const },
  { key: 'newest', label: 'Newest', dir: 'desc' as const },
  { key: 'score',  label: 'Score',  dir: 'desc' as const },
]

interface ColSort { key: string; dir: 'asc' | 'desc' }

function sortContacts(list: Contact[], key: string, dir: 'asc' | 'desc'): Contact[] {
  const d = dir === 'asc' ? 1 : -1
  return [...list].sort((a, b) => {
    if (key === 'name')   return d * (a.name ?? '').localeCompare(b.name ?? '')
    if (key === 'newest') return d * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    if (key === 'score')  return d * (a.score - b.score)
    return 0
  })
}

interface ClientBoardProps {
  contacts: Contact[]
  statusDefs: ContactStatusDef[]
  onChangeStatus: (contactId: string, status: string | null) => void
  onClickContact: (contact: Contact) => void
}

const PAGE = 15

export default function ClientBoard({ contacts, statusDefs, onChangeStatus, onClickContact }: ClientBoardProps) {
  const [draggingId, setDraggingId]   = useState<string | null>(null)
  const [overCol,    setOverCol]      = useState<string | null>(null)
  const [justDropId, setJustDropId]   = useState<string | null>(null)
  const [expanded,   setExpanded]     = useState<Record<string, boolean>>({})
  const [colSorts,   setColSorts]     = useState<Record<string, ColSort>>(() => {
    const init: Record<string, ColSort> = { __none__: { key: 'newest', dir: 'desc' } }
    statusDefs.forEach((s) => { init[s.key] = { key: 'newest', dir: 'desc' } })
    return init
  })

  function cycleSort(col: string) {
    setColSorts((prev) => {
      const cur = prev[col] ?? { key: 'newest', dir: 'desc' }
      const idx = KB_SORTS.findIndex((s) => s.key === cur.key)
      const next = KB_SORTS[(idx + 1) % KB_SORTS.length]
      return { ...prev, [col]: { key: next.key, dir: next.dir } }
    })
  }

  const allCols = ['__none__', ...statusDefs.map((s) => s.key)]

  const grouped = useMemo(() => {
    const g: Record<string, Contact[]> = {}
    allCols.forEach((col) => { g[col] = [] })
    contacts.forEach((c) => {
      const st = c.status ?? '__none__'
      if (g[st] !== undefined) g[st].push(c)
      else g['__none__'].push(c)
    })
    allCols.forEach((col) => {
      const s = colSorts[col]
      if (s) g[col] = sortContacts(g[col], s.key, s.dir)
    })
    return g
  }, [contacts, colSorts, allCols.join(',')])

  function getColContacts(col: string): Contact[] {
    const list = grouped[col] ?? []
    if (!justDropId || !list.find((x) => x.id === justDropId)) return list
    const card = list.find((x) => x.id === justDropId)!
    return [card, ...list.filter((x) => x.id !== justDropId)]
  }

  function handleDrop(col: string, e: React.DragEvent) {
    e.preventDefault()
    setOverCol(null)
    if (!draggingId) return
    const newStatus = col === '__none__' ? null : col
    onChangeStatus(draggingId, newStatus)
    setJustDropId(draggingId)
    setDraggingId(null)
    setTimeout(() => setJustDropId(null), 1200)
  }

  const colLabel = (col: string) =>
    col === '__none__' ? 'No Status' : statusDefs.find((s) => s.key === col)?.name ?? col

  return (
    <div className="flex gap-3 h-full overflow-x-auto p-4 pb-6 items-start">
      {allCols.map((col) => {
        const all  = getColContacts(col)
        const tot  = all.length
        const isEx = expanded[col]
        const vis  = isEx ? all : all.slice(0, PAGE)
        const more = tot > PAGE && !isEx
        const isNone = col === '__none__'
        const cc   = isNone ? '#94a3b8' : statusColor(col)
        const sort = colSorts[col] ?? { key: 'newest', dir: 'desc' }
        const sortLabel = KB_SORTS.find((s) => s.key === sort.key)?.label ?? 'Sort'

        return (
          <div
            key={col}
            className="flex flex-col shrink-0 rounded-xl border border-gray-100 bg-white"
            style={{ width: 220, minHeight: 120 }}
          >
            {/* Column header */}
            <div className="flex items-center gap-1.5 px-3 py-2.5 border-b border-gray-100">
              {isNone ? (
                <span style={{ color: '#94a3b8', display: 'flex' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                </span>
              ) : (
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: cc }} />
              )}
              <span
                className="text-xs font-semibold truncate"
                style={{ color: isNone ? '#94a3b8' : '#334155' }}
              >
                {colLabel(col)}
              </span>
              <span className="text-2xs text-gray-400 ml-1">{tot}</span>
              <button
                className="ml-auto flex items-center gap-1 px-1 py-0.5 rounded text-2xs text-gray-400 hover:text-primary transition-colors"
                onClick={() => cycleSort(col)}
                title="Cycle sort"
              >
                <span>{sortLabel}</span>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><line x1="3" y1="18" x2="9" y2="18"/></svg>
              </button>
            </div>

            {/* Drop zone + cards */}
            <div
              className="flex-1 min-h-[80px] p-2 transition-colors rounded-b-xl"
              style={{ background: overCol === col ? `${cc}0a` : undefined }}
              onDragOver={(e) => { e.preventDefault(); setOverCol(col) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol(null) }}
              onDrop={(e) => handleDrop(col, e)}
            >
              {/* Drop indicator */}
              {overCol === col && (
                <div className="h-0.5 rounded-full mb-2" style={{ background: cc }} />
              )}

              {vis.length === 0 && !draggingId && (
                <p className="text-center text-2xs text-gray-300 py-5">
                  {isNone ? 'No unassigned contacts' : 'No contacts'}
                </p>
              )}

              {vis.map((c) => {
                const displayName = c.displayAs === 'company' && c.company ? c.company : c.name
                const isDragging  = draggingId === c.id
                const justLanded  = justDropId === c.id

                return (
                  <div
                    key={c.id}
                    draggable
                    data-card-id={c.id}
                    className={`mb-1.5 p-2.5 rounded-lg border cursor-grab active:cursor-grabbing transition-all select-none ${
                      isDragging  ? 'opacity-40 scale-95' :
                      justLanded  ? 'ring-2 ring-primary/40' : ''
                    }`}
                    style={{ background: '#fff', borderColor: '#e2e8f0', boxShadow: isDragging ? 'none' : '0 1px 3px rgba(0,0,0,.06)' }}
                    onDragStart={(e) => { setDraggingId(c.id); e.dataTransfer.setData('text/plain', c.id) }}
                    onDragEnd={() => { setDraggingId(null); setOverCol(null) }}
                    onClick={() => onClickContact(c)}
                  >
                    <p className="text-xs font-semibold text-brand-navy truncate leading-snug">{displayName}</p>
                    {c.phone1 && (
                      <p className="text-2xs text-gray-400 mt-0.5 truncate">{c.phone1}</p>
                    )}
                    {(c.types.length > 0 || c.source) && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {c.types.slice(0, 2).map((t) => (
                          <span key={t} className="badge badge-inactive">{t}</span>
                        ))}
                        {c.source && (
                          <span className="badge" style={{ background: `${cc}14`, color: cc }}>{c.source}</span>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}

              {more && (
                <button
                  className="w-full py-2 text-2xs font-semibold text-primary hover:underline"
                  onClick={() => setExpanded((p) => ({ ...p, [col]: true }))}
                >
                  Show {tot - PAGE} more
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
