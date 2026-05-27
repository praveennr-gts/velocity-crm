import { useState } from 'react'
import { useUpdateContact, useContactStatusDefs, useContactTypeDefs } from '@/hooks/useContacts'
import type { ContactDetail, Contact } from '@/types/contacts'

interface Props {
  contact: ContactDetail
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-2xs font-medium text-gray-400 uppercase tracking-wide">{label}</dt>
      <dd className="mt-0.5 text-sm text-brand-navy">{value || <span className="text-gray-300">—</span>}</dd>
    </div>
  )
}

export default function InfoTab({ contact }: Props) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Partial<Contact>>({})
  const update = useUpdateContact(contact.id)
  const { data: statusDefs = [] } = useContactStatusDefs()
  const { data: typeDefs = [] }   = useContactTypeDefs()

  function startEdit() {
    setForm({
      name:       contact.name,
      firstName:  contact.firstName ?? '',
      lastName:   contact.lastName  ?? '',
      displayAs:  contact.displayAs,
      email:      contact.email     ?? '',
      phone1:     contact.phone1    ?? '',
      phone1Type: contact.phone1Type ?? 'mobile',
      phone2:     contact.phone2    ?? '',
      phone2Type: contact.phone2Type ?? 'office',
      company:    contact.company   ?? '',
      title:      contact.title     ?? '',
      address:    contact.address   ?? '',
      city:       contact.city      ?? '',
      state:      contact.state     ?? '',
      zip:        contact.zip       ?? '',
      country:    contact.country   ?? '',
      status:     contact.status    ?? '',
      source:     contact.source    ?? '',
      score:      contact.score,
      types:      contact.types,
    })
    setEditing(true)
  }

  async function save() {
    await update.mutateAsync(form)
    setEditing(false)
  }

  const set = (k: keyof Contact, v: unknown) =>
    setForm((f) => ({ ...f, [k]: v }))

  if (editing) {
    return (
      <div className="p-6 max-w-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-sm font-semibold text-brand-navy">Edit contact</h2>
          <div className="flex gap-2">
            <button className="btn-secondary text-xs" onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn-primary text-xs" disabled={update.isPending} onClick={save}>
              {update.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>

        {update.isError && (
          <p className="text-xs text-red-500 mb-4">Failed to save. Please try again.</p>
        )}

        <div className="space-y-5">
          {/* Display as */}
          <div className="flex gap-3">
            {(['person', 'company'] as const).map((v) => (
              <label key={v} className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={form.displayAs === v}
                  onChange={() => set('displayAs', v)}
                  className="accent-primary"
                />
                <span className="text-sm capitalize">{v}</span>
              </label>
            ))}
          </div>

          {/* Name row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">First name</label>
              <input className="input" value={form.firstName ?? ''} onChange={(e) => set('firstName', e.target.value)} />
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Last name</label>
              <input className="input" value={form.lastName ?? ''} onChange={(e) => set('lastName', e.target.value)} />
            </div>
          </div>

          {/* Company / Title */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Company</label>
              <input className="input" value={form.company ?? ''} onChange={(e) => set('company', e.target.value)} />
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Title</label>
              <input className="input" value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} />
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="block text-2xs font-medium text-gray-500 mb-1">Email</label>
            <input type="email" className="input" value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} />
          </div>

          {/* Phones */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Phone 1</label>
              <div className="flex gap-1.5">
                <input className="input flex-1" value={form.phone1 ?? ''} onChange={(e) => set('phone1', e.target.value)} />
                <select className="input w-24" value={form.phone1Type ?? 'mobile'} onChange={(e) => set('phone1Type', e.target.value)}>
                  <option value="mobile">Mobile</option>
                  <option value="office">Office</option>
                  <option value="home">Home</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Phone 2</label>
              <div className="flex gap-1.5">
                <input className="input flex-1" value={form.phone2 ?? ''} onChange={(e) => set('phone2', e.target.value)} />
                <select className="input w-24" value={form.phone2Type ?? 'office'} onChange={(e) => set('phone2Type', e.target.value)}>
                  <option value="mobile">Mobile</option>
                  <option value="office">Office</option>
                  <option value="home">Home</option>
                </select>
              </div>
            </div>
          </div>

          {/* Address */}
          <div>
            <label className="block text-2xs font-medium text-gray-500 mb-1">Address</label>
            <input className="input mb-1.5" placeholder="Street" value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} />
            <div className="grid grid-cols-4 gap-1.5">
              <input className="input col-span-2" placeholder="City"  value={form.city  ?? ''} onChange={(e) => set('city',  e.target.value)} />
              <input className="input"            placeholder="State" value={form.state ?? ''} onChange={(e) => set('state', e.target.value)} />
              <input className="input"            placeholder="Zip"   value={form.zip   ?? ''} onChange={(e) => set('zip',   e.target.value)} />
            </div>
          </div>

          {/* Status / Source */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Status</label>
              <select className="input" value={form.status ?? ''} onChange={(e) => set('status', e.target.value)}>
                <option value="">— None —</option>
                {statusDefs.map((s) => (
                  <option key={s.id} value={s.key}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Source</label>
              <input className="input" value={form.source ?? ''} onChange={(e) => set('source', e.target.value)} />
            </div>
          </div>

          {/* Score */}
          <div>
            <label className="block text-2xs font-medium text-gray-500 mb-1">
              Score <span className="text-primary font-semibold">{form.score}</span>
            </label>
            <input
              type="range" min={0} max={100}
              value={form.score ?? 50}
              onChange={(e) => set('score', Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>

          {/* Types */}
          {typeDefs.length > 0 && (
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Types</label>
              <div className="flex flex-wrap gap-2">
                {typeDefs.map((t) => {
                  const active = (form.types ?? []).includes(t.key)
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        const cur = form.types ?? []
                        set('types', active ? cur.filter((x) => x !== t.key) : [...cur, t.key])
                      }}
                      className={`px-2.5 py-1 rounded-full text-2xs font-medium border transition-colors ${
                        active
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-primary hover:text-primary'
                      }`}
                    >
                      {t.name}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── Read view ────────────────────────────────────────────────────────────────
  return (
    <div className="p-6 max-w-2xl">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-semibold text-brand-navy">Contact info</h2>
        <button className="btn-secondary text-xs" onClick={startEdit}>Edit</button>
      </div>

      <dl className="grid grid-cols-2 gap-x-8 gap-y-5">
        <Field label="Name"     value={contact.name} />
        <Field label="Email"    value={contact.email} />
        <Field label="Phone 1"  value={contact.phone1 ? `${contact.phone1}${contact.phone1Type ? ` (${contact.phone1Type})` : ''}` : null} />
        <Field label="Phone 2"  value={contact.phone2 ? `${contact.phone2}${contact.phone2Type ? ` (${contact.phone2Type})` : ''}` : null} />
        <Field label="Company"  value={contact.company} />
        <Field label="Title"    value={contact.title} />
        <Field label="Status"   value={contact.status} />
        <Field label="Source"   value={contact.source} />
        <Field label="Score"    value={String(contact.score)} />
        <Field label="Added"    value={contact.addedDate ?? contact.createdAt.slice(0, 10)} />
      </dl>

      {(contact.address || contact.city) && (
        <div className="mt-5 pt-5 border-t border-gray-100">
          <dt className="text-2xs font-medium text-gray-400 uppercase tracking-wide mb-1">Address</dt>
          <dd className="text-sm text-brand-navy">
            {[contact.address, contact.city, contact.state, contact.zip, contact.country]
              .filter(Boolean)
              .join(', ')}
          </dd>
        </div>
      )}

      {contact.types.length > 0 && (
        <div className="mt-5 pt-5 border-t border-gray-100">
          <dt className="text-2xs font-medium text-gray-400 uppercase tracking-wide mb-2">Types</dt>
          <dd className="flex flex-wrap gap-1.5">
            {contact.types.map((t) => (
              <span key={t} className="badge badge-inactive">{t}</span>
            ))}
          </dd>
        </div>
      )}

      {contact.tagLabels.length > 0 && (
        <div className="mt-4">
          <dt className="text-2xs font-medium text-gray-400 uppercase tracking-wide mb-2">Tags</dt>
          <dd className="flex flex-wrap gap-1.5">
            {contact.tagLabels.map((t) => (
              <span key={t} className="badge badge-new">{t}</span>
            ))}
          </dd>
        </div>
      )}
    </div>
  )
}
