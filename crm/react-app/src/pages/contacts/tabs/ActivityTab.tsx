import { useState } from 'react'
import { socialApi } from '@/api/socialClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

interface ContactActivity {
  id: string
  contactId: string
  type: 'Call' | 'Email' | 'Meeting' | 'Tour' | 'Text' | 'Task'
  subtype: string | null
  subject: string | null
  message: string | null
  location: string | null
  scheduledAt: string | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

function useContactActivities(contactId: string) {
  return useQuery({
    queryKey: ['contact-activities', contactId],
    queryFn: () =>
      socialApi.get<ContactActivity[]>(`/activities?contactId=${contactId}&limit=50`),
    enabled: !!contactId,
  })
}

const TYPE_ICONS: Record<string, string> = {
  Call: '📞', Email: '✉️', Meeting: '🤝', Tour: '🏠', Text: '💬', Task: '✅',
}

function fmtDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const ACTIVITY_TYPES = ['Call', 'Email', 'Meeting', 'Tour', 'Text', 'Task'] as const

interface Props { contactId: string }

export default function ActivityTab({ contactId }: Props) {
  const { data: activities = [], isLoading } = useContactActivities(contactId)
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ type: 'Call', subject: '', message: '' })

  const addActivity = useMutation({
    mutationFn: (body: typeof form & { contactId: string }) =>
      socialApi.post<ContactActivity>('/activities', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contact-activities', contactId] })
      setShowForm(false)
      setForm({ type: 'Call', subject: '', message: '' })
    },
  })

  const deleteActivity = useMutation({
    mutationFn: (id: string) => socialApi.delete(`/activities/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contact-activities', contactId] }),
  })

  return (
    <div className="p-6 max-w-2xl">
      <div className="mb-5">
        {showForm ? (
          <div className="card p-4 mb-4">
            <p className="text-xs font-semibold text-brand-navy mb-3">Log activity</p>
            <div className="flex gap-2 flex-wrap mb-3">
              {ACTIVITY_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, type: t }))}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    form.type === t
                      ? 'bg-primary text-white border-primary'
                      : 'border-gray-200 text-gray-600 hover:border-primary'
                  }`}
                >
                  {TYPE_ICONS[t]} {t}
                </button>
              ))}
            </div>
            <input
              className="input mb-2"
              placeholder="Subject (optional)"
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
            />
            <textarea
              className="input resize-none min-h-[72px] mb-3"
              placeholder="Notes / message"
              value={form.message}
              onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
            />
            <div className="flex justify-end gap-2">
              <button className="btn-secondary text-xs" onClick={() => setShowForm(false)}>Cancel</button>
              <button
                className="btn-primary text-xs"
                disabled={addActivity.isPending}
                onClick={() => addActivity.mutate({ ...form, contactId })}
              >
                {addActivity.isPending ? 'Saving…' : 'Log'}
              </button>
            </div>
          </div>
        ) : (
          <button className="btn-secondary text-xs" onClick={() => setShowForm(true)}>
            + Log activity
          </button>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : activities.length === 0 ? (
        <p className="text-sm text-gray-400">No activities yet.</p>
      ) : (
        <div className="space-y-2">
          {activities.map((a) => (
            <div key={a.id} className="card px-4 py-3 flex items-start gap-3">
              <span className="text-base shrink-0 mt-0.5">{TYPE_ICONS[a.type] ?? '📌'}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-brand-navy">{a.type}{a.subject ? ` — ${a.subject}` : ''}</span>
                  <span className="text-2xs text-gray-400">{fmtDate(a.scheduledAt ?? a.createdAt)}</span>
                </div>
                {a.message && <p className="text-xs text-gray-600 mt-1">{a.message}</p>}
                {a.completedAt && <p className="text-2xs text-green-600 mt-0.5">✓ Completed {fmtDate(a.completedAt)}</p>}
              </div>
              <button
                className="text-2xs text-gray-300 hover:text-red-400 shrink-0"
                onClick={() => deleteActivity.mutate(a.id)}
              >×</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
