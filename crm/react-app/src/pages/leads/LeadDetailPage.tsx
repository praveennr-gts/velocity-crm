import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useLead, useDeleteLead } from '@/hooks/useLeads'
import LeadInfoTab from './tabs/LeadInfoTab'
import LeadActivityTab from './tabs/LeadActivityTab'
import LeadAssociationsTab from './tabs/LeadAssociationsTab'

type Tab = 'info' | 'activity' | 'associations'

function workflowBadge(status: string) {
  switch (status) {
    case 'new':      return 'badge-new'
    case 'active':   return 'badge-active'
    case 'inactive': return 'badge-inactive'
    default:         return 'badge-inactive'
  }
}

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('info')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const { data: lead, isLoading, isError } = useLead(id!)
  const deleteLead = useDeleteLead()

  async function handleDelete() {
    await deleteLead.mutateAsync(id!)
    navigate('/leads')
  }

  if (isLoading) {
    return <div className="flex items-center justify-center h-64 text-sm text-gray-400">Loading…</div>
  }

  if (isError || !lead) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <p className="text-sm text-red-500">Lead not found.</p>
        <Link to="/leads" className="btn-secondary text-xs">← Back to leads</Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-6 py-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <Link to="/leads" className="text-gray-400 hover:text-gray-600 text-lg leading-none">←</Link>
            <div>
              <h1 className="text-base font-semibold text-brand-navy flex items-center gap-2">
                {lead.name}
                {lead.leadFlag === 'hot' && (
                  <span className="badge badge-hot">Hot</span>
                )}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <span className={`badge ${workflowBadge(lead.status)} capitalize`}>{lead.status}</span>
                {lead.leadStatusKey && (
                  <span className="text-2xs text-gray-400">{lead.leadStatusKey}</span>
                )}
                {lead.leadTypeKey && (
                  <span className="badge badge-inactive capitalize">{lead.leadTypeKey}</span>
                )}
                {lead.source && (
                  <span className="text-2xs text-gray-400">via {lead.source}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {lead.contactId && (
              <Link to={`/contacts/${lead.contactId}`} className="btn-secondary text-xs">
                View contact
              </Link>
            )}
            <button className="btn-secondary text-xs" onClick={() => setShowDeleteConfirm(true)}>
              Delete
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mt-4 -mb-4">
          {(['info', 'activity', 'associations'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors capitalize ${
                tab === t
                  ? 'border-primary text-primary'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t}
              {t === 'activity' && lead.recentActivities.length > 0 && (
                <span className="ml-1.5 bg-gray-100 text-gray-500 rounded-full px-1.5 py-0.5 text-2xs">
                  {lead.recentActivities.length}
                </span>
              )}
              {t === 'associations' && lead.recordAssociations.length > 0 && (
                <span className="ml-1.5 bg-gray-100 text-gray-500 rounded-full px-1.5 py-0.5 text-2xs">
                  {lead.recordAssociations.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        {tab === 'info'         && <LeadInfoTab         lead={lead} />}
        {tab === 'activity'     && <LeadActivityTab     leadId={id!} initialActivities={lead.recentActivities} />}
        {tab === 'associations' && <LeadAssociationsTab associations={lead.recordAssociations} />}
      </div>

      {/* Delete confirm */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card p-6 w-80">
            <h2 className="text-sm font-semibold text-brand-navy mb-2">Delete lead?</h2>
            <p className="text-xs text-gray-500 mb-5">
              This will permanently remove the lead for <strong>{lead.name}</strong>.
            </p>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary text-xs" onClick={() => setShowDeleteConfirm(false)}>Cancel</button>
              <button
                className="btn-danger text-xs"
                disabled={deleteLead.isPending}
                onClick={handleDelete}
              >
                {deleteLead.isPending ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
