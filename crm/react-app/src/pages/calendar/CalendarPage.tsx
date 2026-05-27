import { useState } from 'react'
import { socialApi } from '@/api/socialClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

interface CalendarEvent {
  id: string
  title: string
  description: string | null
  location: string | null
  startAt: string
  endAt: string
  allDay: boolean
  provider: 'google' | 'outlook' | 'internal'
  externalId: string | null
  contactId: string | null
  contactName: string | null
  orphaned: boolean
}

function useCalendarEvents(from: string, to: string) {
  return useQuery({
    queryKey: ['calendar-events', from, to],
    queryFn: () =>
      socialApi.get<CalendarEvent[]>(`/calendar/events?from=${from}&to=${to}`),
  })
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function isSameDay(a: string, b: Date) {
  const da = new Date(a)
  return da.getFullYear() === b.getFullYear() &&
    da.getMonth() === b.getMonth() &&
    da.getDate() === b.getDate()
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate()
}

export default function CalendarPage() {
  const today = new Date()
  const [viewDate, setViewDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [selectedDay, setSelectedDay] = useState<Date | null>(today)

  const year  = viewDate.getFullYear()
  const month = viewDate.getMonth()

  const fromISO = new Date(year, month, 1).toISOString()
  const toISO   = new Date(year, month + 1, 0, 23, 59, 59).toISOString()

  const { data: events = [], isLoading } = useCalendarEvents(fromISO, toISO)

  const qc = useQueryClient()
  const deleteEvent = useMutation({
    mutationFn: (id: string) => socialApi.delete(`/calendar/events/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['calendar-events'] }),
  })

  const firstDayOfMonth = new Date(year, month, 1).getDay()
  const totalDays = daysInMonth(year, month)
  const monthName = viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  const selectedEvents = selectedDay
    ? events.filter((e) => isSameDay(e.startAt, selectedDay))
    : []

  function prevMonth() { setViewDate(new Date(year, month - 1, 1)) }
  function nextMonth() { setViewDate(new Date(year, month + 1, 1)) }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white">
        <h1 className="text-base font-semibold text-brand-navy">Calendar</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-gray-600">{monthName}</span>
          <div className="flex gap-1">
            <button className="btn-secondary py-1 px-2 text-xs" onClick={prevMonth}>‹</button>
            <button className="btn-secondary py-1 px-2 text-xs" onClick={nextMonth}>›</button>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Calendar grid */}
        <div className="flex-1 p-4">
          <div className="grid grid-cols-7 gap-px bg-gray-200 rounded-lg overflow-hidden">
            {/* Day headers */}
            {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d) => (
              <div key={d} className="bg-gray-50 text-center py-2 text-2xs font-semibold text-gray-500 uppercase">{d}</div>
            ))}

            {/* Empty leading cells */}
            {Array.from({ length: firstDayOfMonth }).map((_, i) => (
              <div key={`empty-${i}`} className="bg-white min-h-[80px]" />
            ))}

            {/* Day cells */}
            {Array.from({ length: totalDays }, (_, i) => {
              const day = new Date(year, month, i + 1)
              const dayEvents = events.filter((e) => isSameDay(e.startAt, day))
              const isToday   = isSameDay(today.toISOString(), day)
              const isSelected = selectedDay && isSameDay(selectedDay.toISOString(), day)

              return (
                <div
                  key={i}
                  onClick={() => setSelectedDay(day)}
                  className={`bg-white min-h-[80px] p-1.5 cursor-pointer hover:bg-gray-50 transition-colors ${isSelected ? 'ring-2 ring-primary ring-inset' : ''}`}
                >
                  <span className={`inline-flex w-6 h-6 items-center justify-center rounded-full text-xs font-medium ${
                    isToday ? 'bg-primary text-white' : 'text-gray-700'
                  }`}>
                    {i + 1}
                  </span>
                  <div className="mt-1 space-y-0.5">
                    {dayEvents.slice(0, 3).map((e) => (
                      <div key={e.id} className={`text-2xs px-1 py-0.5 rounded truncate ${
                        e.orphaned ? 'bg-amber-100 text-amber-700' : 'bg-primary-light text-primary'
                      }`}>
                        {e.title}
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <p className="text-2xs text-gray-400 pl-1">+{dayEvents.length - 3} more</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Day detail panel */}
        <div className="w-72 border-l border-gray-100 flex flex-col">
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-xs font-semibold text-brand-navy">
              {selectedDay ? fmtDay(selectedDay.toISOString()) : 'Select a day'}
            </p>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {isLoading ? (
              <p className="text-xs text-gray-400">Loading…</p>
            ) : selectedEvents.length === 0 ? (
              <p className="text-xs text-gray-400">No events</p>
            ) : (
              selectedEvents.map((e) => (
                <div key={e.id} className={`card p-3 ${e.orphaned ? 'border-amber-200 bg-amber-50' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-brand-navy truncate">{e.title}</p>
                      {!e.allDay && (
                        <p className="text-2xs text-gray-400 mt-0.5">
                          {fmtTime(e.startAt)} – {fmtTime(e.endAt)}
                        </p>
                      )}
                      {e.location && <p className="text-2xs text-gray-400">{e.location}</p>}
                      {e.contactName && (
                        <p className="text-2xs text-gray-500 mt-1">Contact: {e.contactName}</p>
                      )}
                      {e.orphaned && (
                        <p className="text-2xs text-amber-600 mt-1">⚠ Contact not found</p>
                      )}
                    </div>
                    <button
                      onClick={() => deleteEvent.mutate(e.id)}
                      className="text-2xs text-gray-300 hover:text-red-400 shrink-0"
                    >
                      ×
                    </button>
                  </div>
                  <div className="mt-2">
                    <span className={`text-2xs font-medium capitalize ${
                      e.provider === 'google'  ? 'text-blue-500' :
                      e.provider === 'outlook' ? 'text-indigo-500' : 'text-gray-400'
                    }`}>{e.provider}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
