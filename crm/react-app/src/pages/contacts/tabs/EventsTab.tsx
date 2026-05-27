import { useState, useMemo } from 'react'
import { socialApi } from '@/api/socialClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

interface CalendarEvent {
  id: string
  contactId: string | null
  title: string
  type: 'Call' | 'Meeting' | 'Tour' | 'Task' | 'Other'
  location: string | null
  startAt: string
  endAt: string | null
  googleEventId: string | null
  createdAt: string
}

function useContactEvents(contactId: string) {
  return useQuery({
    queryKey: ['contact-events', contactId],
    queryFn: () => socialApi.get<CalendarEvent[]>(`/calendar/events?contactId=${contactId}`),
    enabled: !!contactId,
  })
}

const TYPE_ICONS: Record<string, string> = {
  Call: '📞', Meeting: '🤝', Tour: '🏠', Task: '✅', Other: '📌',
}

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
const DAYS = ['MON','TUE','WED','THU','FRI','SAT','SUN']

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function dateKey(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

interface Props { contactId: string }

export default function EventsTab({ contactId }: Props) {
  const { data: events = [], isLoading } = useContactEvents(contactId)
  const qc = useQueryClient()

  const today = new Date()
  const [month, setMonth] = useState(today.getMonth())
  const [year, setYear] = useState(today.getFullYear())
  const [selDay, setSelDay] = useState(today.getDate())
  const [search, setSearch] = useState('')

  const deleteEvent = useMutation({
    mutationFn: (id: string) => socialApi.delete(`/calendar/events/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contact-events', contactId] }),
  })

  const eventsByDay = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {}
    for (const ev of events) {
      const k = ev.startAt.slice(0, 10)
      if (!map[k]) map[k] = []
      map[k].push(ev)
    }
    return map
  }, [events])

  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7
  const weeks: (number | null)[][] = []
  let week: (number | null)[] = Array(firstDow).fill(null)
  for (let d = 1; d <= daysInMonth; d++) {
    week.push(d)
    if (week.length === 7) { weeks.push(week); week = [] }
  }
  if (week.length) weeks.push([...week, ...Array(7 - week.length).fill(null)])

  const selKey = dateKey(year, month, selDay)
  const searchLc = search.trim().toLowerCase()

  const dayEvents = searchLc
    ? events.filter(e =>
        e.title.toLowerCase().includes(searchLc) ||
        (e.location ?? '').toLowerCase().includes(searchLc) ||
        e.type.toLowerCase().includes(searchLc))
    : (eventsByDay[selKey] ?? [])

  const prevMonth = () => { if (month === 0) { setMonth(11); setYear(y => y - 1) } else setMonth(m => m - 1); setSelDay(1) }
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear(y => y + 1) } else setMonth(m => m + 1); setSelDay(1) }

  return (
    <div className="p-6 flex gap-6 h-full">
      {/* Calendar */}
      <div className="w-64 shrink-0 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <button onClick={prevMonth} className="text-gray-400 hover:text-gray-600 text-lg leading-none">‹</button>
          <span className="text-xs font-semibold text-brand-navy uppercase tracking-wide">
            {MONTHS[month]} {year}
          </span>
          <button onClick={nextMonth} className="text-gray-400 hover:text-gray-600 text-lg leading-none">›</button>
        </div>

        <div className="grid grid-cols-7 mb-1">
          {DAYS.map(d => (
            <div key={d} className="text-center text-2xs font-medium text-gray-400 py-1">{d.slice(0, 1)}</div>
          ))}
        </div>

        <div className="flex-1">
          {weeks.map((wk, wi) => (
            <div key={wi} className="grid grid-cols-7">
              {wk.map((d, di) => {
                const isToday = d !== null && today.getFullYear() === year && today.getMonth() === month && today.getDate() === d
                const isSel = d === selDay
                const hasEv = d !== null && !!eventsByDay[dateKey(year, month, d)]
                return (
                  <div
                    key={di}
                    onClick={() => d && setSelDay(d)}
                    className={`
                      flex items-center justify-center h-8 text-xs rounded transition-colors
                      ${d ? 'cursor-pointer' : ''}
                      ${isSel ? 'bg-primary text-white font-semibold' : hasEv ? 'bg-indigo-50 text-primary font-medium' : isToday ? 'text-primary font-medium' : 'text-gray-600'}
                      ${d && !isSel ? 'hover:bg-gray-100' : ''}
                    `}
                  >
                    {d ?? ''}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Event list */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-center gap-2 mb-4">
          <input
            className="input flex-1 text-xs"
            placeholder="Search events…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button onClick={() => setSearch('')} className="text-xs text-gray-400 hover:text-gray-600">✕</button>
          )}
        </div>

        {!search && (
          <p className="text-xs font-medium text-gray-500 mb-3">
            {MONTHS[month]} {selDay}, {year}
          </p>
        )}

        {isLoading ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : dayEvents.length === 0 ? (
          <p className="text-sm text-gray-400">{search ? 'No matching events.' : 'No events on this day.'}</p>
        ) : (
          <div className="space-y-2">
            {dayEvents.map((ev) => (
              <div key={ev.id} className="card px-4 py-3 flex items-start gap-3">
                <span className="text-base shrink-0 mt-0.5">{TYPE_ICONS[ev.type] ?? '📌'}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-brand-navy">{ev.title}</span>
                    {ev.googleEventId && (
                      <span className="text-2xs text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded">G</span>
                    )}
                  </div>
                  <p className="text-2xs text-gray-400 mt-0.5">
                    {fmtTime(ev.startAt)}{ev.endAt ? ` – ${fmtTime(ev.endAt)}` : ''}
                    {ev.location ? ` · ${ev.location}` : ''}
                  </p>
                  {search && (
                    <p className="text-2xs text-gray-400">{ev.startAt.slice(0, 10)}</p>
                  )}
                </div>
                <button
                  className="text-2xs text-gray-300 hover:text-red-400 shrink-0"
                  onClick={() => deleteEvent.mutate(ev.id)}
                >×</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
