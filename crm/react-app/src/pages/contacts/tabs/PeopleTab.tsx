import { useState } from 'react'
import { useAddPerson, useUpdatePerson, useDeletePerson } from '@/hooks/useContacts'
import type { ContactPerson } from '@/types/contacts'

interface Props {
  contactId: string
  initialPeople: ContactPerson[]
}

const ROLES = ['Primary', 'Spouse', 'Partner', 'Co-Signer', 'Attorney', 'Family Member', 'Other']

type PersonForm = {
  name: string
  email: string
  phone1: string
  phone1Type: string
  role: string
  company: string
  title: string
}

const emptyForm = (): PersonForm => ({
  name: '', email: '', phone1: '', phone1Type: 'mobile', role: 'Primary', company: '', title: '',
})

export default function PeopleTab({ contactId, initialPeople }: Props) {
  const [people]      = useState<ContactPerson[]>(initialPeople)
  const [adding,  setAdding]  = useState(false)
  const [editId,  setEditId]  = useState<string | null>(null)
  const [form,    setForm]    = useState<PersonForm>(emptyForm())

  const addPerson    = useAddPerson(contactId)
  const updatePerson = useUpdatePerson(contactId)
  const deletePerson = useDeletePerson(contactId)

  const set = (k: keyof PersonForm, v: string) => setForm((f) => ({ ...f, [k]: v }))

  async function submitAdd() {
    if (!form.name.trim()) return
    await addPerson.mutateAsync({
      name:       form.name.trim(),
      email:      form.email.trim() || null,
      phone1:     form.phone1.trim() || null,
      phone1Type: form.phone1Type || null,
      role:       form.role || null,
      company:    form.company.trim() || null,
      title:      form.title.trim() || null,
    })
    setAdding(false)
    setForm(emptyForm())
  }

  async function submitEdit(personId: string) {
    await updatePerson.mutateAsync({
      personId,
      body: {
        name:       form.name.trim(),
        email:      form.email.trim() || null,
        phone1:     form.phone1.trim() || null,
        phone1Type: form.phone1Type || null,
        role:       form.role || null,
        company:    form.company.trim() || null,
        title:      form.title.trim() || null,
      },
    })
    setEditId(null)
  }

  function startEdit(p: ContactPerson) {
    setEditId(p.id)
    setForm({
      name:       p.name ?? '',
      email:      p.email ?? '',
      phone1:     p.phone1 ?? '',
      phone1Type: p.phone1Type ?? 'mobile',
      role:       p.role ?? 'Primary',
      company:    p.company ?? '',
      title:      p.title ?? '',
    })
  }

  return (
    <div className="p-6 max-w-2xl">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-semibold text-brand-navy">Household / People</h2>
        {!adding && (
          <button className="btn-secondary text-xs" onClick={() => { setAdding(true); setForm(emptyForm()) }}>
            + Add person
          </button>
        )}
      </div>

      {/* Add form */}
      {adding && (
        <PersonFormCard
          form={form} set={set}
          onSave={submitAdd} onCancel={() => setAdding(false)}
          saving={addPerson.isPending}
          title="New person"
        />
      )}

      {/* List */}
      {people.length === 0 && !adding ? (
        <p className="text-sm text-gray-400">No household members added yet.</p>
      ) : (
        <div className="space-y-3">
          {people.map((p) =>
            editId === p.id ? (
              <PersonFormCard
                key={p.id}
                form={form} set={set}
                onSave={() => submitEdit(p.id)} onCancel={() => setEditId(null)}
                saving={updatePerson.isPending}
                title="Edit person"
              />
            ) : (
              <div key={p.id} className="card p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium text-brand-navy">{p.name}</p>
                    {p.role && <span className="badge badge-inactive mt-0.5">{p.role}</span>}
                    {p.email && <p className="text-2xs text-gray-500 mt-1">{p.email}</p>}
                    {p.phone1 && (
                      <p className="text-2xs text-gray-500">
                        {p.phone1}{p.phone1Type ? ` (${p.phone1Type})` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button className="text-2xs text-gray-400 hover:text-primary" onClick={() => startEdit(p)}>Edit</button>
                    <button className="text-2xs text-gray-400 hover:text-red-500" onClick={() => deletePerson.mutate(p.id)}>Remove</button>
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  )
}

interface FormCardProps {
  form: PersonForm
  set: (k: keyof PersonForm, v: string) => void
  onSave: () => void
  onCancel: () => void
  saving: boolean
  title: string
}

function PersonFormCard({ form, set, onSave, onCancel, saving, title }: FormCardProps) {
  return (
    <div className="card p-4 mb-4">
      <p className="text-xs font-semibold text-brand-navy mb-3">{title}</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-2xs text-gray-500 mb-1">Name *</label>
          <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div>
          <label className="block text-2xs text-gray-500 mb-1">Role</label>
          <select className="input" value={form.role} onChange={(e) => set('role', e.target.value)}>
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-2xs text-gray-500 mb-1">Email</label>
          <input type="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} />
        </div>
        <div>
          <label className="block text-2xs text-gray-500 mb-1">Phone</label>
          <div className="flex gap-1.5">
            <input className="input flex-1" value={form.phone1} onChange={(e) => set('phone1', e.target.value)} />
            <select className="input w-24" value={form.phone1Type} onChange={(e) => set('phone1Type', e.target.value)}>
              <option value="mobile">Mobile</option>
              <option value="office">Office</option>
              <option value="home">Home</option>
            </select>
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2 mt-3">
        <button className="btn-secondary text-xs" onClick={onCancel}>Cancel</button>
        <button className="btn-primary text-xs" disabled={saving || !form.name.trim()} onClick={onSave}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  )
}
