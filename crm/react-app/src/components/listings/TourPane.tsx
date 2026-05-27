import { useState, useMemo, useRef, useEffect } from 'react'

interface TourListing {
  id: string
  address: string
  city: string
  state: string
  price: number | null
  beds: number | null
  baths: number | null
  sqft: number | null
  type: string | null
  photos: string[]
}

interface TourPaneProps {
  allListings:  TourListing[]
  selectedIds:  Set<string>
  contactName?: string
  onClose:      () => void
  onSave?:      (data: { count: number; date: string; notes: string }) => void
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

function today(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function fmtDateLong(s: string): string {
  try {
    const [Y, M, D] = s.split('-')
    return new Date(+Y, +M - 1, +D).toLocaleDateString(undefined, {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
    })
  } catch { return s }
}

function fmtTime12(s: string): string {
  try {
    const [H, Mn] = s.split(':')
    let h = +H; const ap = h >= 12 ? 'PM' : 'AM'
    h = h % 12; if (!h) h = 12
    return `${h}:${Mn} ${ap}`
  } catch { return s }
}

function fmtPrice(n: number | null): string {
  if (!n) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
}

export default function TourPane({ allListings, selectedIds, contactName = 'Client', onClose, onSave }: TourPaneProps) {
  const [ordered,     setOrdered]    = useState<string[]>(() => [...selectedIds])
  const [tourDate,    setTourDate]   = useState(today)
  const [tourTime,    setTourTime]   = useState('10:00')
  const [notes,       setNotes]      = useState('')
  const [stopNotes,   setStopNotes]  = useState<Record<string, string>>({})
  const [expandedId,  setExpandedId] = useState<string | null>(null)
  const [q,           setQ]          = useState('')
  const [saving,      setSaving]     = useState(false)
  const [pdfBusy,     setPdfBusy]    = useState(false)

  // Drag-to-reorder state
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [overIdx, setOverIdx] = useState<number | null>(null)

  const byId = useMemo(() => {
    const m: Record<string, TourListing> = {}
    allListings.forEach((l) => { m[l.id] = l })
    return m
  }, [allListings])

  const orderedListings = ordered.map((id) => byId[id]).filter(Boolean)

  const suggestions = useMemo(() => {
    const nq = q.trim().toLowerCase()
    if (!nq) return []
    return allListings
      .filter((l) => !ordered.includes(l.id) && (l.address + ' ' + l.city).toLowerCase().includes(nq))
      .slice(0, 6)
  }, [q, ordered, allListings])

  function addListing(id: string) {
    setOrdered((prev) => [...prev, id])
    setQ('')
  }

  function removeListing(id: string) {
    setOrdered((prev) => prev.filter((x) => x !== id))
  }

  // Drag-to-reorder handlers
  function handleDragStart(idx: number) { setDragIdx(idx) }
  function handleDragOver(idx: number, e: React.DragEvent) {
    e.preventDefault(); setOverIdx(idx)
  }
  function handleDragEnd() {
    if (dragIdx !== null && overIdx !== null && dragIdx !== overIdx) {
      setOrdered((prev) => {
        const next = [...prev]
        const [moved] = next.splice(dragIdx, 1)
        next.splice(overIdx, 0, moved)
        return next
      })
    }
    setDragIdx(null); setOverIdx(null)
  }

  const subjectLine = `Tour — ${orderedListings.length} ${orderedListings.length === 1 ? 'property' : 'properties'} · ${tourDate}`
  const printAreaRef = useRef<HTMLDivElement>(null)

  async function handleSave() {
    if (saving) return
    if (!orderedListings.length) { alert('Add at least one listing to save the tour.'); return }
    setSaving(true)
    try {
      onSave?.({ count: orderedListings.length, date: tourDate, notes })
      onClose()
    } catch (e) {
      alert('Couldn\'t save tour: ' + ((e as Error)?.message ?? e))
    } finally {
      setSaving(false)
    }
  }

  async function handleDownloadPdf() {
    if (pdfBusy) return
    if (!orderedListings.length) { alert('Add at least one listing before downloading.'); return }
    setPdfBusy(true)
    try {
      window.print()
    } finally {
      setPdfBusy(false)
    }
  }

  const FOOTER_H = 64

  return (
    <div style={{ position: 'fixed', left: 0, right: 0, top: 0, bottom: 0, zIndex: 2000, display: 'flex', pointerEvents: 'none' }}>
      <div style={{ width: '100%', maxWidth: 1280, height: '100%', background: '#f4f6fb', boxShadow: '18px 0 48px rgba(15,23,32,.2)', display: 'flex', flexDirection: 'row', pointerEvents: 'auto', overflow: 'hidden' }}>

        {/* ── Left rail ─────────────────────────────────────────────────── */}
        <div style={{ width: 440, minWidth: 380, maxWidth: 500, display: 'flex', flexDirection: 'column', borderRight: '1px solid #d5d9e2', background: '#fff' }}>
          {/* Header */}
          <div style={{ height: 51, background: '#5a52e0', display: 'flex', alignItems: 'center', gap: 10, padding: '0 18px', flexShrink: 0 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>
            </svg>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Plan Tour</span>
            <div style={{ flex: 1 }} />
            <button
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,.8)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)' }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.8)'; e.currentTarget.style.background = 'transparent' }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          {/* Scrollable body */}
          <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px', paddingBottom: FOOTER_H + 24 }}>
            {/* Buyer */}
            <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, marginBottom: 14, overflow: 'hidden' }}>
              <div style={{ background: '#f8fafc', padding: '10px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#5a52e0', textTransform: 'uppercase', letterSpacing: '.3px' }}>Buyer</span>
              </div>
              <div style={{ padding: '10px 16px', fontSize: 12, color: '#64748b' }}>{contactName}</div>
            </div>

            {/* Date & Time */}
            <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, marginBottom: 14, overflow: 'hidden' }}>
              <div style={{ background: '#f8fafc', padding: '10px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#5a52e0', textTransform: 'uppercase', letterSpacing: '.3px' }}>When</span>
              </div>
              <div style={{ display: 'flex', gap: 8, padding: '12px 16px' }}>
                <input
                  type="date"
                  value={tourDate}
                  onChange={(e) => setTourDate(e.target.value)}
                  className="input flex-1"
                  style={{ height: 34, fontSize: 13 }}
                />
                <input
                  type="time"
                  value={tourTime}
                  onChange={(e) => setTourTime(e.target.value)}
                  className="input"
                  style={{ width: 120, height: 34, fontSize: 13 }}
                />
              </div>
            </div>

            {/* Stops */}
            <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, marginBottom: 14, overflow: 'visible' }}>
              <div style={{ background: '#f8fafc', padding: '10px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '10px 10px 0 0' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2" strokeLinecap="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#5a52e0', textTransform: 'uppercase', letterSpacing: '.3px' }}>Stops ({orderedListings.length})</span>
              </div>

              {/* Add search */}
              <div style={{ position: 'relative' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderBottom: '1px solid #e5e7eb', background: '#f9fafb' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Add listing by address"
                    style={{ border: 'none', outline: 'none', background: 'transparent', flex: 1, fontSize: 12, color: '#64748b', fontFamily: "'Open Sans', sans-serif" }}
                  />
                </div>
                {suggestions.length > 0 && (
                  <div style={{ position: 'absolute', left: 0, right: 0, top: 42, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 12px 28px rgba(15,23,32,.12)', zIndex: 10, overflow: 'hidden' }}>
                    {suggestions.map((l, idx) => (
                      <div
                        key={l.id}
                        onClick={() => addListing(l.id)}
                        style={{ padding: '10px 14px', fontSize: 12, color: '#475569', cursor: 'pointer', borderTop: idx ? '1px solid #eef2f7' : 'none' }}
                        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = '#f5f3ff' }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = '#fff' }}
                      >
                        <div style={{ fontWeight: 600, color: '#334155' }}>{l.address}</div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.city}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Drag-to-reorder list */}
              {orderedListings.map((l, i) => {
                const letter  = i < 26 ? LETTERS[i] : String(i + 1)
                const isLast  = i === orderedListings.length - 1
                const hasNote = !!(stopNotes[l.id]?.trim())
                const expanded = expandedId === l.id

                return (
                  <div key={l.id}>
                    <div
                      draggable
                      onDragStart={() => handleDragStart(i)}
                      onDragOver={(e) => handleDragOver(i, e)}
                      onDragEnd={handleDragEnd}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px',
                        background: i % 2 ? '#f9fafb' : '#fff',
                        borderBottom: isLast && !expanded ? 'none' : '1px solid #e5e7eb',
                        borderRadius: isLast && !expanded ? '0 0 10px 10px' : 0,
                        cursor: 'grab',
                        outline: dragIdx === i ? '1px solid #5a52e0' : 'none',
                        opacity: dragIdx === i ? 0.5 : 1,
                        borderTop: overIdx === i && dragIdx !== i ? '2px solid #5a52e0' : undefined,
                      }}
                    >
                      <span style={{ color: '#cbd5e1', cursor: 'grab', display: 'flex' }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="9" y1="6" x2="9" y2="6"/><line x1="15" y1="6" x2="15" y2="6"/><line x1="9" y1="12" x2="9" y2="12"/><line x1="15" y1="12" x2="15" y2="12"/><line x1="9" y1="18" x2="9" y2="18"/><line x1="15" y1="18" x2="15" y2="18"/></svg>
                      </span>
                      <div style={{ width: 26, height: 26, borderRadius: '4px 4px 4px 0', background: '#5a52e0', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{letter}</div>
                      {l.photos[0] ? (
                        <img src={l.photos[0]} alt="" style={{ width: 54, height: 42, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: 54, height: 42, borderRadius: 4, background: '#e2e8f0', flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, color: '#334155', fontWeight: 600, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.address}</div>
                        <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.3 }}>{l.city}</div>
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtPrice(l.price)}</div>
                      <button
                        title={expanded ? 'Hide note' : hasNote ? 'Edit note' : 'Add note'}
                        onClick={() => setExpandedId(expanded ? null : l.id)}
                        style={{ width: 26, height: 26, border: `1px solid ${expanded || hasNote ? '#5a52e0' : '#d5d9e2'}`, borderRadius: 5, background: expanded || hasNote ? '#f5f3ff' : '#fff', color: expanded || hasNote ? '#5a52e0' : '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all .15s' }}
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      </button>
                      <button
                        onClick={() => removeListing(l.id)}
                        style={{ width: 26, height: 26, border: '1px solid #d5d9e2', borderRadius: 5, background: '#fff', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all .15s' }}
                        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = '#fecaca'; (e.currentTarget as HTMLElement).style.color = '#ef4444' }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = '#d5d9e2'; (e.currentTarget as HTMLElement).style.color = '#94a3b8' }}
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                      </button>
                    </div>
                    {expanded && (
                      <div style={{ padding: '10px 14px 12px 56px', background: i % 2 ? '#f9fafb' : '#fff', borderBottom: isLast ? 'none' : '1px solid #e5e7eb', borderRadius: isLast ? '0 0 10px 10px' : 0 }}>
                        <textarea
                          value={stopNotes[l.id] || ''}
                          onChange={(e) => setStopNotes((p) => ({ ...p, [l.id]: e.target.value }))}
                          placeholder={`Notes for ${letter} · ${l.address}`}
                          style={{ width: '100%', minHeight: 60, padding: '8px 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontFamily: "'Open Sans', sans-serif", fontSize: 12, color: '#334155', resize: 'vertical', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>
                    )}
                  </div>
                )
              })}

              {orderedListings.length === 0 && (
                <div style={{ padding: '18px 16px', fontSize: 12, color: '#94a3b8', textAlign: 'center', borderRadius: '0 0 10px 10px' }}>
                  Select listings to add stops.
                </div>
              )}
            </div>

            {/* General notes */}
            <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ background: '#f8fafc', padding: '10px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#5a52e0', textTransform: 'uppercase', letterSpacing: '.3px' }}>Notes</span>
              </div>
              <div style={{ padding: '10px 14px' }}>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes for this tour (parking, meeting point, etc.)"
                  style={{ width: '100%', minHeight: 64, padding: '8px 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontFamily: "'Open Sans', sans-serif", fontSize: 12, color: '#334155', resize: 'vertical', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ── Right pane: Route Preview + Booklet ────────────────────────── */}
        <div style={{ flex: 1, minWidth: 520, display: 'flex', flexDirection: 'column', background: '#f7f8fb' }}>
          {/* Sub-header */}
          <div style={{ height: 51, background: '#eef1f6', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', borderBottom: '1px solid #d5d9e2', flexShrink: 0 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#5a52e0', textTransform: 'uppercase', letterSpacing: '.3px' }}>Route Preview</span>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              {orderedListings.length ? `${fmtDateLong(tourDate)} · ${fmtTime12(tourTime)}` : 'No stops'}
            </span>
          </div>

          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', paddingBottom: FOOTER_H }}>
            {/* Map placeholder */}
            <div style={{ height: 200, background: '#dde3ec', borderBottom: '1px solid #d5d9e2', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8 }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>
              <div style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', lineHeight: 1.4 }}>
                Map view · {orderedListings.length} stop{orderedListings.length !== 1 ? 's' : ''}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', padding: '0 16px' }}>
                {orderedListings.map((l, i) => (
                  <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 4, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 4, padding: '3px 7px', fontSize: 11 }}>
                    <div style={{ width: 16, height: 16, borderRadius: '2px 2px 2px 0', background: '#5a52e0', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700, flexShrink: 0 }}>
                      {i < 26 ? LETTERS[i] : String(i + 1)}
                    </div>
                    <span style={{ color: '#475569', maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.address}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Booklet preview */}
            <div style={{ flex: 1, minHeight: 0, overflow: 'auto', background: '#f7f8fb', padding: '18px 18px 24px' }}>
              <div ref={printAreaRef} style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
                {/* Cover page */}
                <div style={{ width: 550, background: '#fff', border: '1px solid #d5d9e2', boxShadow: '0 1px 3px rgba(15,23,32,.08)', padding: '36px 40px', boxSizing: 'border-box', fontFamily: "'Open Sans', sans-serif", display: 'flex', flexDirection: 'column' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.18em', color: '#5a52e0', textTransform: 'uppercase', marginBottom: 8 }}>Property Tour</div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: '#1f2937', lineHeight: 1.2, marginBottom: 8 }}>{contactName}</div>
                  <div style={{ fontSize: 13, color: '#475569', marginBottom: 20 }}>{fmtDateLong(tourDate)} · {fmtTime12(tourTime)}</div>
                  <div style={{ height: 1, background: '#e5e7eb', marginBottom: 16 }} />
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 10 }}>
                    Itinerary · {orderedListings.length} {orderedListings.length === 1 ? 'stop' : 'stops'}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {orderedListings.map((l, i) => {
                      const letter = i < 26 ? LETTERS[i] : String(i + 1)
                      return (
                        <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: i < orderedListings.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                          <div style={{ width: 28, height: 28, borderRadius: '4px 4px 4px 0', background: '#5a52e0', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{letter}</div>
                          {l.photos[0] ? (
                            <img src={l.photos[0]} alt="" style={{ width: 54, height: 40, borderRadius: 3, objectFit: 'cover', flexShrink: 0 }} />
                          ) : (
                            <div style={{ width: 54, height: 40, borderRadius: 3, background: '#e2e8f0', flexShrink: 0 }} />
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: '#1f2937' }}>{l.address}</div>
                            <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.city}</div>
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#0f1f75', whiteSpace: 'nowrap' }}>{fmtPrice(l.price)}</div>
                        </div>
                      )
                    })}
                    {orderedListings.length === 0 && (
                      <div style={{ padding: '16px 0', fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>No stops yet.</div>
                    )}
                  </div>
                  {notes.trim() && (
                    <>
                      <div style={{ height: 1, background: '#e5e7eb', margin: '20px 0 12px' }} />
                      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 }}>Notes</div>
                      <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{notes}</div>
                    </>
                  )}
                  <div style={{ flex: 1 }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#94a3b8', marginTop: 20 }}>
                    <span>Velocity CRM · Tour Itinerary</span>
                    <span>Page 1</span>
                  </div>
                </div>

                {/* Per-listing pages */}
                {orderedListings.map((l, i) => {
                  const letter = i < 26 ? LETTERS[i] : String(i + 1)
                  const ppsf   = l.sqft && l.price ? Math.round(l.price / l.sqft) : null
                  return (
                    <div key={l.id} style={{ width: 550, background: '#fff', border: '1px solid #d5d9e2', boxShadow: '0 1px 3px rgba(15,23,32,.08)', padding: '32px 36px', boxSizing: 'border-box', fontFamily: "'Open Sans', sans-serif", display: 'flex', flexDirection: 'column' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                        <div style={{ width: 30, height: 30, borderRadius: '4px 4px 4px 0', background: '#5a52e0', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>{letter}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 16, fontWeight: 700, color: '#1f2937', lineHeight: 1.15 }}>{l.address}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.city}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 16, fontWeight: 700, color: '#0f1f75' }}>{fmtPrice(l.price)}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.type || '—'}</div>
                        </div>
                      </div>

                      {l.photos[0] ? (
                        <img src={l.photos[0]} alt="" style={{ width: '100%', height: 200, objectFit: 'cover', borderRadius: 4, marginBottom: 16 }} />
                      ) : (
                        <div style={{ width: '100%', height: 200, background: '#e2e8f0', borderRadius: 4, marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 24 }}>🏠</div>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 16 }}>
                        {[
                          [l.beds,  'Bedrooms'],
                          [l.baths, 'Bathrooms'],
                          [l.sqft?.toLocaleString(), 'Sq Ft'],
                          [ppsf ? `$${ppsf.toLocaleString()}` : '—', '$/Sq Ft'],
                        ].map(([v, lbl]) => (
                          <div key={String(lbl)} style={{ padding: '9px 10px', background: '#f1f5f9', borderRadius: 4, textAlign: 'center' }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#1f2937' }}>{v ?? '—'}</div>
                            <div style={{ fontSize: 10, color: '#94a3b8', letterSpacing: '.06em', textTransform: 'uppercase', marginTop: 2 }}>{lbl}</div>
                          </div>
                        ))}
                      </div>

                      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 }}>Notes for this stop</div>
                      {stopNotes[l.id]?.trim() ? (
                        <div style={{ flex: 1, border: '1px solid #e5e7eb', borderRadius: 4, minHeight: 80, padding: '9px 11px', fontSize: 12, color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{stopNotes[l.id]}</div>
                      ) : (
                        <div style={{ flex: 1, border: '1px dashed #e5e7eb', borderRadius: 4, minHeight: 80 }} />
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#94a3b8', marginTop: 16 }}>
                        <span>{contactName} · {fmtDateLong(tourDate)}</span>
                        <span>Page {i + 2}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        {/* ── Footer ──────────────────────────────────────────────────────── */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: FOOTER_H, background: '#fff', borderTop: '1px solid #d5d9e2', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, padding: '0 22px', zIndex: 3 }}>
          <span style={{ flex: 1, fontSize: 11, color: '#94a3b8', fontFamily: "'Open Sans', sans-serif" }}>
            {orderedListings.length ? subjectLine : 'Add at least one stop'}
          </span>
          <button
            onClick={onClose}
            style={{ height: 36, padding: '0 16px', border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', color: '#475569', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: "'Open Sans', sans-serif", textTransform: 'uppercase', letterSpacing: '.04em' }}
          >
            Cancel
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={pdfBusy || !orderedListings.length}
            style={{ height: 36, padding: '0 16px', border: `1px solid ${pdfBusy || !orderedListings.length ? '#e5e7eb' : '#5a52e0'}`, borderRadius: 6, background: '#fff', color: pdfBusy || !orderedListings.length ? '#cbd5e1' : '#5a52e0', fontSize: 12, fontWeight: 600, cursor: pdfBusy || !orderedListings.length ? 'not-allowed' : 'pointer', fontFamily: "'Open Sans', sans-serif", textTransform: 'uppercase', letterSpacing: '.04em', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
            <span>{pdfBusy ? 'Generating…' : 'Print / PDF'}</span>
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !orderedListings.length}
            style={{ height: 36, padding: '0 18px', border: `1px solid ${saving || !orderedListings.length ? '#cbd5e1' : '#5a52e0'}`, borderRadius: 6, background: saving || !orderedListings.length ? '#cbd5e1' : '#5a52e0', color: '#fff', fontSize: 12, fontWeight: 700, cursor: saving || !orderedListings.length ? 'not-allowed' : 'pointer', fontFamily: "'Open Sans', sans-serif", textTransform: 'uppercase', letterSpacing: '.04em', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            <span>{saving ? 'Saving…' : 'Save Tour'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
