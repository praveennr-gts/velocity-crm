import { useState } from 'react'
import { socialApi } from '@/api/socialClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

interface Deal {
  id: string
  contactId: string
  title: string
  stage: string
  value: number | null
  closeDate: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

const STAGES = ['Lead', 'Qualified', 'Offer', 'Under Contract', 'Closed Won', 'Closed Lost']

function useDeals(contactId: string) {
  return useQuery({
    queryKey: ['deals', contactId],
    queryFn: () => socialApi.get<Deal[]>(`/deals?contactId=${contactId}`),
    enabled: !!contactId,
  })
}

function fmtPrice(n: number | null) {
  if (!n) return null
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
}

function fmtDate(iso: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function stageColor(stage: string) {
  switch (stage) {
    case 'Closed Won':  return 'bg-green-50 text-green-700'
    case 'Closed Lost': return 'bg-red-50 text-red-500'
    case 'Under Contract': return 'bg-blue-50 text-blue-600'
    default: return 'badge-inactive'
  }
}

interface Props { contactId: string }

export default function DealsTab({ contactId }: Props) {
  const { data: deals = [], isLoading } = useDeals(contactId)
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ title: '', stage: 'Lead', value: '', closeDate: '', notes: '' })
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const addDeal = useMutation({
    mutationFn: (body: Omit<Deal, 'id' | 'createdAt' | 'updatedAt'>) =>
      socialApi.post<Deal>('/deals', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['deals', contactId] })
      setShowForm(false)
      setForm({ title: '', stage: 'Lead', value: '', closeDate: '', notes: '' })
    },
  })

  const updateStage = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: string }) =>
      socialApi.patch<Deal>(`/deals/${id}`, { stage }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['deals', contactId] }),
  })

  const deleteDeal = useMutation({
    mutationFn: (id: string) => socialApi.delete(`/deals/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['deals', contactId] }),
  })

  return (
    <div className="p-6 max-w-xl">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-semibold text-brand-navy">Deals</h2>
        {!showForm && (
          <button className="btn-secondary text-xs" onClick={() => setShowForm(true)}>+ Add deal</button>
        )}
      </div>

      {showForm && (
        <div className="card p-4 mb-5 space-y-3">
          <input className="input" placeholder="Deal title *" value={form.title} onChange={(e) => set('title', e.target.value)} autoFocus />
          <div className="grid grid-cols-2 gap-3">
            <select className="input" value={form.stage} onChange={(e) => set('stage', e.target.value)}>
              {STAGES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <input type="number" className="input" placeholder="Value ($)" value={form.value} onChange={(e) => set('value', e.target.value)} />
          </div>
          <input type="date" className="input" value={form.closeDate} onChange={(e) => set('closeDate', e.target.value)} />
          <textarea className="input resize-none min-h-[60px]" placeholder="Notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          <div className="flex justify-end gap-2">
            <button className="btn-secondary text-xs" onClick={() => setShowForm(false)}>Cancel</button>
            <button
              className="btn-primary text-xs"
              disabled={!form.title.trim() || addDeal.isPending}
              onClick={() => addDeal.mutate({
                contactId, title: form.title.trim(), stage: form.stage,
                value: form.value ? Number(form.value) : null,
                closeDate: form.closeDate || null,
                notes: form.notes.trim() || null,
              })}
            >
              {addDeal.isPending ? 'Adding…' : 'Add deal'}
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : deals.length === 0 ? (
        <p className="text-sm text-gray-400">No deals yet.</p>
      ) : (
        <div className="space-y-3">
          {deals.map((deal) => (
            <div key={deal.id} className="card p-4">
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-brand-navy">{deal.title}</p>
                  {fmtPrice(deal.value) && (
                    <p className="text-xs font-semibold text-primary mt-0.5">{fmtPrice(deal.value)}</p>
                  )}
                  {deal.closeDate && (
                    <p className="text-2xs text-gray-400">Close: {fmtDate(deal.closeDate)}</p>
                  )}
                  {deal.notes && (
                    <p className="text-xs text-gray-500 mt-1">{deal.notes}</p>
                  )}
                </div>
                <button className="text-2xs text-gray-300 hover:text-red-400 ml-2" onClick={() => deleteDeal.mutate(deal.id)}>×</button>
              </div>

              {/* Stage selector */}
              <div className="flex gap-1 mt-3 flex-wrap">
                {STAGES.map((s) => (
                  <button
                    key={s}
                    onClick={() => updateStage.mutate({ id: deal.id, stage: s })}
                    className={`px-2 py-0.5 rounded text-2xs font-medium transition-colors ${
                      deal.stage === s ? stageColor(s) : 'text-gray-400 hover:text-gray-600'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
