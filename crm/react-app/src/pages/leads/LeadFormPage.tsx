import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useCreateLead, useLeadStatusDefs, useLeadTypeDefs } from '@/hooks/useLeads'
import type { Lead } from '@/types/leads'

type Form = {
  name: string
  email: string
  phone: string
  source: string
  message: string
  listing: string
  status: string
  leadStatusKey: string
  leadTypeKey: string
  leadFlag: string
  referralAmount: string
}

const empty = (): Form => ({
  name: '', email: '', phone: '', source: '', message: '', listing: '',
  status: 'new', leadStatusKey: '', leadTypeKey: '', leadFlag: '', referralAmount: '',
})

const WORKFLOW_STATUSES = ['new', 'active', 'inactive']
const FLAG_OPTIONS      = [{ value: '', label: '— None —' }, { value: 'hot', label: 'Hot' }, { value: 'warm', label: 'Warm' }, { value: 'cold', label: 'Cold' }]

export default function LeadFormPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState<Form>(empty())
  const [error, setError] = useState('')

  const create = useCreateLead()
  const { data: statusDefs = [] } = useLeadStatusDefs()
  const { data: typeDefs   = [] } = useLeadTypeDefs()

  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!form.name.trim()) { setError('Name is required.'); return }

    const body: Partial<Lead> = {
      name:          form.name.trim(),
      email:         form.email.trim()         || null,
      phone:         form.phone.trim()         || null,
      source:        form.source.trim()        || null,
      message:       form.message.trim()       || null,
      listing:       form.listing.trim()       || null,
      status:        form.status,
      leadStatusKey: form.leadStatusKey        || null,
      leadTypeKey:   form.leadTypeKey          || null,
      leadFlag:      form.leadFlag             || null,
      referralAmount: form.referralAmount ? Number(form.referralAmount) : null,
    }

    try {
      const created = await create.mutateAsync(body)
      navigate(`/leads/${created.id}`)
    } catch {
      setError('Failed to create lead. Please try again.')
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="bg-white border-b border-gray-100 px-6 py-4 flex items-center gap-3">
        <Link to="/leads" className="text-gray-400 hover:text-gray-600 text-lg leading-none">←</Link>
        <h1 className="text-base font-semibold text-brand-navy">New lead</h1>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <form onSubmit={handleSubmit} className="max-w-xl space-y-5">
          {error && <p className="text-xs text-red-500">{error}</p>}

          <div>
            <label className="block text-2xs font-medium text-gray-500 mb-1">Name *</label>
            <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Email</label>
              <input type="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} />
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Phone</label>
              <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Source</label>
              <input className="input" value={form.source} onChange={(e) => set('source', e.target.value)} />
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Listing</label>
              <input className="input" value={form.listing} onChange={(e) => set('listing', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-2xs font-medium text-gray-500 mb-1">Message</label>
            <textarea
              className="input resize-none min-h-[80px]"
              value={form.message}
              onChange={(e) => set('message', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Workflow status</label>
              <select className="input" value={form.status} onChange={(e) => set('status', e.target.value)}>
                {WORKFLOW_STATUSES.map((s) => (
                  <option key={s} value={s} className="capitalize">{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Lead status</label>
              <select className="input" value={form.leadStatusKey} onChange={(e) => set('leadStatusKey', e.target.value)}>
                <option value="">— None —</option>
                {statusDefs.map((s) => <option key={s.id} value={s.key}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Lead type</label>
              <select className="input" value={form.leadTypeKey} onChange={(e) => set('leadTypeKey', e.target.value)}>
                <option value="">— None —</option>
                {typeDefs.map((t) => <option key={t.id} value={t.key}>{t.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Flag</label>
              <select className="input" value={form.leadFlag} onChange={(e) => set('leadFlag', e.target.value)}>
                {FLAG_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Referral amount ($)</label>
              <input
                type="number" min={0} step={0.01} className="input"
                value={form.referralAmount}
                onChange={(e) => set('referralAmount', e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button type="submit" className="btn-primary" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Create lead'}
            </button>
            <Link to="/leads" className="btn-secondary">Cancel</Link>
          </div>
        </form>
      </div>
    </div>
  )
}
