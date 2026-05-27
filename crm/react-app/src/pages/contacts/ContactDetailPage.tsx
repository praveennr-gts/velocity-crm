import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useContact, useDeleteContact } from '@/hooks/useContacts'
import InfoTab from './tabs/InfoTab'
import NotesTab from './tabs/NotesTab'
import PeopleTab from './tabs/PeopleTab'
import ActivityTab from './tabs/ActivityTab'
import TagsTab from './tabs/TagsTab'
import TasksTab from './tabs/TasksTab'
import DealsTab from './tabs/DealsTab'
import EventsTab from './tabs/EventsTab'
import CampaignsTab from './tabs/CampaignsTab'
import PortfolioTab from './tabs/PortfolioTab'
import ListingsTab from './tabs/ListingsTab'

type Tab = 'info' | 'notes' | 'people' | 'listings' | 'portfolio' | 'activity' | 'tags' | 'tasks' | 'deals' | 'events' | 'campaigns'

export default function ContactDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('info')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const { data: contact, isLoading, isError } = useContact(id!)
  const deleteContact = useDeleteContact()

  async function handleDelete() {
    await deleteContact.mutateAsync(id!)
    navigate('/contacts')
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-gray-400">
        Loading…
      </div>
    )
  }

  if (isError || !contact) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <p className="text-sm text-red-500">Contact not found.</p>
        <Link to="/contacts" className="btn-secondary text-xs">← Back to contacts</Link>
      </div>
    )
  }

  const displayName = contact.displayAs === 'company' && contact.company
    ? contact.company
    : contact.name

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <Link to="/contacts" className="text-gray-400 hover:text-gray-600 text-lg leading-none">←</Link>
            <div>
              <h1 className="text-base font-semibold text-brand-navy">{displayName}</h1>
              <div className="flex items-center gap-2 mt-1">
                {contact.status && (
                  <span className="badge badge-active capitalize">{contact.status}</span>
                )}
                {contact.company && contact.displayAs !== 'company' && (
                  <span className="text-2xs text-gray-400">{contact.company}</span>
                )}
                {contact.source && (
                  <span className="text-2xs text-gray-400">via {contact.source}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              className="btn-secondary text-xs"
              onClick={() => setShowDeleteConfirm(true)}
            >
              Delete
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mt-4 -mb-4 overflow-x-auto">
          {(['info', 'notes', 'people', 'listings', 'portfolio', 'activity', 'tags', 'tasks', 'deals', 'events', 'campaigns'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors capitalize whitespace-nowrap ${
                tab === t
                  ? 'border-primary text-primary'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t}
              {t === 'notes' && contact.noteHistory.length > 0 && (
                <span className="ml-1.5 bg-gray-100 text-gray-500 rounded-full px-1.5 py-0.5 text-2xs">
                  {contact.noteHistory.length}
                </span>
              )}
              {t === 'people' && contact.people.length > 0 && (
                <span className="ml-1.5 bg-gray-100 text-gray-500 rounded-full px-1.5 py-0.5 text-2xs">
                  {contact.people.length}
                </span>
              )}
              {t === 'tags' && contact.tags.length > 0 && (
                <span className="ml-1.5 bg-gray-100 text-gray-500 rounded-full px-1.5 py-0.5 text-2xs">
                  {contact.tags.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className={`flex-1 ${tab === 'listings' ? 'overflow-hidden flex flex-col' : 'overflow-y-auto'}`}>
        {tab === 'info'     && <InfoTab     contact={contact} />}
        {tab === 'notes'    && <NotesTab    contactId={id!} initialNotes={contact.noteHistory} />}
        {tab === 'people'   && <PeopleTab   contactId={id!} initialPeople={contact.people} />}
        {tab === 'activity' && <ActivityTab contactId={id!} />}
        {tab === 'tags'     && <TagsTab     contact={contact} />}
        {tab === 'tasks'    && <TasksTab    contactId={id!} />}
        {tab === 'deals'    && <DealsTab    contactId={id!} />}
        {tab === 'events'    && <EventsTab    contactId={id!} />}
        {tab === 'campaigns'  && <CampaignsTab />}
        {tab === 'portfolio'  && <PortfolioTab  contactId={id!} contactEmail={contact.email} />}
        {tab === 'listings'   && <ListingsTab   contactId={id!} contactName={contact.name} />}
      </div>

      {/* Delete confirm */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card p-6 w-80">
            <h2 className="text-sm font-semibold text-brand-navy mb-2">Delete contact?</h2>
            <p className="text-xs text-gray-500 mb-5">
              This will permanently remove <strong>{displayName}</strong> and all their data.
            </p>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary text-xs" onClick={() => setShowDeleteConfirm(false)}>
                Cancel
              </button>
              <button
                className="btn-danger text-xs"
                disabled={deleteContact.isPending}
                onClick={handleDelete}
              >
                {deleteContact.isPending ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
