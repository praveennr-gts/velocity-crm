import { useState } from 'react'
import { useUpdateLead, useLeadStatusDefs, useLeadTypeDefs } from '@/hooks/useLeads'
import type { LeadDetail, Lead } from '@/types/leads'

interface Props { lead: LeadDetail }

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-2xs font-medium text-gray-400 uppercase tracking-wide">{label}</dt>
      <dd className="mt-0.5 text-sm text-brand-navy">{value || <span className="text-gray-300">—</span>}</dd>
    </div>
  )
}

function fmtDate(iso: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

const WORKFLOW_STATUSES = ['new', 'active', 'inactive', 'converted', 'archived']
const FLAG_OPTIONS      = [{ value: '', label: '— None —' }, { value: 'hot', label: 'Hot' }, { value: 'warm', label: 'Warm' }, { value: 'cold', label: 'Cold' }]

export default function LeadInfoTab({ lead }: Props) {
  const [editing, setEditing] = useState(false)
  const [form, setForm]       = useState<Partial<Lead>>({})
  const update = useUpdateLead(lead.id)
  const { data: statusDefs = [] } = useLeadStatusDefs()
  const { data: typeDefs   = [] } = useLeadTypeDefs()

  function startEdit() {
    setForm({
      name:          lead.name,
      email:         lead.email         ?? '',
      phone:         lead.phone         ?? '',
      source:        lead.source        ?? '',
      message:       lead.message       ?? '',
      listing:       lead.listing       ?? '',
      status:        lead.status,
      leadStatusKey: lead.leadStatusKey ?? '',
      leadTypeKey:   lead.leadTypeKey   ?? '',
      leadFlag:      lead.leadFlag      ?? '',
      referralAmount: lead.referralAmount ?? undefined,
    })
    setEditing(true)
  }

  const set = (k: keyof Lead, v: unknown) => setForm((f) => ({ ...f, [k]: v }))

  async function save() {
    await update.mutateAsync(form)
    setEditing(false)
  }

  if (editing) {
    return (
      <div className="p-6 max-w-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-sm font-semibold text-brand-navy">Edit lead</h2>
          <div className="flex gap-2">
            <button className="btn-secondary text-xs" onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn-primary text-xs" disabled={update.isPending} onClick={save}>
              {update.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>

        {update.isError && <p className="text-xs text-red-500 mb-4">Failed to save. Please try again.</p>}

        <div className="space-y-5">
          <div>
            <label className="block text-2xs font-medium text-gray-500 mb-1">Name</label>
            <input className="input" value={form.name ?? ''} onChange={(e) => set('name', e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Email</label>
              <input type="email" className="input" value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} />
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Phone</label>
              <input className="input" value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Source</label>
              <input className="input" value={form.source ?? ''} onChange={(e) => set('source', e.target.value)} />
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Listing</label>
              <input className="input" value={form.listing ?? ''} onChange={(e) => set('listing', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-2xs font-medium text-gray-500 mb-1">Message</label>
            <textarea
              className="input resize-none min-h-[80px]"
              value={form.message ?? ''}
              onChange={(e) => set('message', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Workflow status</label>
              <select className="input" value={form.status ?? ''} onChange={(e) => set('status', e.target.value)}>
                {WORKFLOW_STATUSES.map((s) => (
                  <option key={s} value={s} className="capitalize">{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Lead status</label>
              <select className="input" value={form.leadStatusKey ?? ''} onChange={(e) => set('leadStatusKey', e.target.value)}>
                <option value="">— None —</option>
                {statusDefs.map((s) => (
                  <option key={s.id} value={s.key}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Lead type</label>
              <select className="input" value={form.leadTypeKey ?? ''} onChange={(e) => set('leadTypeKey', e.target.value)}>
                <option value="">— None —</option>
                {typeDefs.map((t) => (
                  <option key={t.id} value={t.key}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Flag</label>
              <select className="input" value={form.leadFlag ?? ''} onChange={(e) => set('leadFlag', e.target.value)}>
                {FLAG_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Referral amount ($)</label>
              <input
                type="number" min={0} step={0.01} className="input"
                value={form.referralAmount ?? ''}
                onChange={(e) => set('referralAmount', e.target.value ? Number(e.target.value) : null)}
              />
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-2xl">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-semibold text-brand-navy">Lead info</h2>
        <button className="btn-secondary text-xs" onClick={startEdit}>Edit</button>
      </div>

      <dl className="grid grid-cols-2 gap-x-8 gap-y-5">
        <Field label="Name"     value={lead.name} />
        <Field label="Email"    value={lead.email} />
        <Field label="Phone"    value={lead.phone} />
        <Field label="Source"   value={lead.source} />
        <Field label="Status"   value={lead.status} />
        <Field label="Lead status" value={lead.leadStatusKey} />
        <Field label="Lead type"   value={lead.leadTypeKey} />
        <Field label="Flag"        value={lead.leadFlag} />
        <Field label="Referral"    value={lead.referralAmount ? `$${lead.referralAmount}` : null} />
        <Field label="Received"    value={fmtDate(lead.receivedAt)} />
        <Field label="Last active" value={fmtDate(lead.dateLastActive)} />
        <Field label="Assigned"    value={fmtDate(lead.dateAssigned)} />
      </dl>

      {lead.message && (
        <div className="mt-5 pt-5 border-t border-gray-100">
          <dt className="text-2xs font-medium text-gray-400 uppercase tracking-wide mb-1">Message</dt>
          <dd className="text-sm text-gray-700 whitespace-pre-wrap">{lead.message}</dd>
        </div>
      )}

      {lead.listing && (
        <div className="mt-4">
          <dt className="text-2xs font-medium text-gray-400 uppercase tracking-wide mb-1">Listing</dt>
          <dd className="text-sm text-brand-navy">{lead.listing}</dd>
        </div>
      )}
    </div>
  )
}
