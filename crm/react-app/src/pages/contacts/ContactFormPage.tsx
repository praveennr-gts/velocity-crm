import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useCreateContact, useContactStatusDefs, useContactTypeDefs } from '@/hooks/useContacts'
import type { Contact } from '@/types/contacts'

type Form = {
  displayAs: 'person' | 'company'
  firstName: string
  lastName: string
  name: string
  email: string
  phone1: string
  phone1Type: string
  phone2: string
  phone2Type: string
  company: string
  title: string
  address: string
  city: string
  state: string
  zip: string
  country: string
  status: string
  source: string
  score: number
  types: string[]
}

const empty = (): Form => ({
  displayAs: 'person', firstName: '', lastName: '', name: '',
  email: '', phone1: '', phone1Type: 'mobile', phone2: '', phone2Type: 'office',
  company: '', title: '', address: '', city: '', state: '', zip: '', country: '',
  status: '', source: '', score: 50, types: [],
})

export default function ContactFormPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState<Form>(empty())
  const [error, setError] = useState('')

  const create = useCreateContact()
  const { data: statusDefs = [] } = useContactStatusDefs()
  const { data: typeDefs = [] }   = useContactTypeDefs()

  const set = (k: keyof Form, v: unknown) => setForm((f) => ({ ...f, [k]: v }))

  // Auto-build name from first+last
  function handleNamePart(k: 'firstName' | 'lastName', v: string) {
    setForm((f) => {
      const updated = { ...f, [k]: v }
      updated.name = [
        k === 'firstName' ? v : f.firstName,
        k === 'lastName'  ? v : f.lastName,
      ].filter(Boolean).join(' ') || v
      return updated
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!form.name.trim() && !form.firstName.trim()) {
      setError('Name is required.')
      return
    }

    const body: Partial<Contact> = {
      displayAs:  form.displayAs,
      name:       form.name.trim() || `${form.firstName} ${form.lastName}`.trim(),
      firstName:  form.firstName.trim() || null,
      lastName:   form.lastName.trim()  || null,
      email:      form.email.trim()     || null,
      phone1:     form.phone1.trim()    || null,
      phone1Type: form.phone1.trim() ? form.phone1Type : null,
      phone2:     form.phone2.trim()    || null,
      phone2Type: form.phone2.trim() ? form.phone2Type : null,
      company:    form.company.trim()   || null,
      title:      form.title.trim()     || null,
      address:    form.address.trim()   || null,
      city:       form.city.trim()      || null,
      state:      form.state.trim()     || null,
      zip:        form.zip.trim()       || null,
      country:    form.country.trim()   || null,
      status:     form.status           || null,
      source:     form.source.trim()    || null,
      score:      form.score,
      types:      form.types,
    }

    try {
      const created = await create.mutateAsync(body)
      navigate(`/contacts/${created.id}`)
    } catch {
      setError('Failed to create contact. Please try again.')
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="bg-white border-b border-gray-100 px-6 py-4 flex items-center gap-3">
        <Link to="/contacts" className="text-gray-400 hover:text-gray-600 text-lg leading-none">←</Link>
        <h1 className="text-base font-semibold text-brand-navy">New contact</h1>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <form onSubmit={handleSubmit} className="max-w-xl space-y-5">
          {error && <p className="text-xs text-red-500">{error}</p>}

          {/* Display as */}
          <div className="flex gap-4">
            {(['person', 'company'] as const).map((v) => (
              <label key={v} className="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={form.displayAs === v} onChange={() => set('displayAs', v)} className="accent-primary" />
                <span className="text-sm capitalize">{v}</span>
              </label>
            ))}
          </div>

          {/* Name */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">First name</label>
              <input className="input" value={form.firstName} onChange={(e) => handleNamePart('firstName', e.target.value)} autoFocus />
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Last name</label>
              <input className="input" value={form.lastName} onChange={(e) => handleNamePart('lastName', e.target.value)} />
            </div>
          </div>

          {/* Company / Title */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Company</label>
              <input className="input" value={form.company} onChange={(e) => set('company', e.target.value)} />
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Title</label>
              <input className="input" value={form.title} onChange={(e) => set('title', e.target.value)} />
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="block text-2xs font-medium text-gray-500 mb-1">Email</label>
            <input type="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </div>

          {/* Phones */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Phone 1</label>
              <div className="flex gap-1.5">
                <input className="input flex-1" value={form.phone1} onChange={(e) => set('phone1', e.target.value)} />
                <select className="input w-24" value={form.phone1Type} onChange={(e) => set('phone1Type', e.target.value)}>
                  <option value="mobile">Mobile</option>
                  <option value="office">Office</option>
                  <option value="home">Home</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Phone 2</label>
              <div className="flex gap-1.5">
                <input className="input flex-1" value={form.phone2} onChange={(e) => set('phone2', e.target.value)} />
                <select className="input w-24" value={form.phone2Type} onChange={(e) => set('phone2Type', e.target.value)}>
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
            <input className="input mb-1.5" placeholder="Street" value={form.address} onChange={(e) => set('address', e.target.value)} />
            <div className="grid grid-cols-4 gap-1.5">
              <input className="input col-span-2" placeholder="City"  value={form.city}  onChange={(e) => set('city',  e.target.value)} />
              <input className="input"            placeholder="State" value={form.state} onChange={(e) => set('state', e.target.value)} />
              <input className="input"            placeholder="Zip"   value={form.zip}   onChange={(e) => set('zip',   e.target.value)} />
            </div>
          </div>

          {/* Status / Source */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Status</label>
              <select className="input" value={form.status} onChange={(e) => set('status', e.target.value)}>
                <option value="">— None —</option>
                {statusDefs.map((s) => <option key={s.id} value={s.key}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-1">Source</label>
              <input className="input" value={form.source} onChange={(e) => set('source', e.target.value)} />
            </div>
          </div>

          {/* Types */}
          {typeDefs.length > 0 && (
            <div>
              <label className="block text-2xs font-medium text-gray-500 mb-2">Types</label>
              <div className="flex flex-wrap gap-2">
                {typeDefs.map((t) => {
                  const active = form.types.includes(t.key)
                  return (
                    <button
                      key={t.id} type="button"
                      onClick={() => set('types', active ? form.types.filter((x) => x !== t.key) : [...form.types, t.key])}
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

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button type="submit" className="btn-primary" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Create contact'}
            </button>
            <Link to="/contacts" className="btn-secondary">Cancel</Link>
          </div>
        </form>
      </div>
    </div>
  )
}
