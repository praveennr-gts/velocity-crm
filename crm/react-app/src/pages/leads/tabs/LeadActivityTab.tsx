import { useState } from 'react'
import { useLeadActivities, useAddLeadActivity, useLeadActivityTypeDefs } from '@/hooks/useLeads'
import type { LeadActivity } from '@/types/leads'

interface Props {
  leadId: string
  initialActivities: LeadActivity[]
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

export default function LeadActivityTab({ leadId, initialActivities }: Props) {
  const [page,     setPage]    = useState(0)
  const [typeCode, setTypeCode] = useState('')
  const [comments, setComments] = useState('')
  const [showForm, setShowForm] = useState(false)

  const PAGE = 50
  const { data, isLoading }         = useLeadActivities(leadId, page * PAGE, PAGE)
  const { data: typeDefs = [] }      = useLeadActivityTypeDefs()
  const addActivity                  = useAddLeadActivity(leadId)

  const activities = data?.items ?? (page === 0 ? initialActivities : [])
  const total      = data?.total  ?? initialActivities.length
  const pages      = Math.ceil(total / PAGE)

  const logTypes = typeDefs.filter((t) => t.isLogType)

  async function handleLog() {
    if (!typeCode) return
    await addActivity.mutateAsync({
      activityTypeCode: Number(typeCode),
      comments: comments.trim() || undefined,
    })
    setComments('')
    setTypeCode('')
    setShowForm(false)
  }

  function typeName(code: number) {
    return typeDefs.find((t) => t.code === code)?.name ?? `Type ${code}`
  }

  return (
    <div className="p-6 max-w-2xl">
      {/* Log activity */}
      <div className="mb-6">
        {showForm ? (
          <div className="card p-4">
            <p className="text-xs font-semibold text-brand-navy mb-3">Log activity</p>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-2xs text-gray-500 mb-1">Activity type</label>
                <select className="input" value={typeCode} onChange={(e) => setTypeCode(e.target.value)}>
                  <option value="">— Select —</option>
                  {logTypes.map((t) => (
                    <option key={t.id} value={t.code}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <textarea
              className="input resize-none min-h-[72px] mb-3"
              placeholder="Comments (optional)"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button className="btn-secondary text-xs" onClick={() => setShowForm(false)}>Cancel</button>
              <button
                className="btn-primary text-xs"
                disabled={!typeCode || addActivity.isPending}
                onClick={handleLog}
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

      {/* List */}
      {isLoading && activities.length === 0 ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : activities.length === 0 ? (
        <p className="text-sm text-gray-400">No activities yet.</p>
      ) : (
        <div className="space-y-2">
          {activities.map((a) => (
            <ActivityRow key={a.id} activity={a} typeName={typeName(a.activityTypeCode)} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between mt-4 text-xs text-gray-500">
          <span>{page * PAGE + 1}–{Math.min((page + 1) * PAGE, total)} of {total}</span>
          <div className="flex gap-1">
            <button className="btn-secondary py-1 px-2 text-2xs disabled:opacity-40" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>‹</button>
            <button className="btn-secondary py-1 px-2 text-2xs disabled:opacity-40" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>›</button>
          </div>
        </div>
      )}
    </div>
  )
}

function ActivityRow({ activity: a, typeName }: { activity: LeadActivity; typeName: string }) {
  return (
    <div className="card px-4 py-3 flex items-start gap-3">
      <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-brand-navy">{typeName}</span>
          <span className="text-2xs text-gray-400">{fmtDate(a.createdAt)}</span>
        </div>
        {a.comments && (
          <p className="text-xs text-gray-600 mt-1 whitespace-pre-wrap">{a.comments}</p>
        )}
      </div>
    </div>
  )
}
