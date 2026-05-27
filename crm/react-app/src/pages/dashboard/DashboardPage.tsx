import { useNavigate } from 'react-router-dom'
import { useContacts } from '@/hooks/useContacts'
import { useLeads } from '@/hooks/useLeads'
import type { Contact } from '@/types/contacts'
import type { Lead } from '@/types/leads'

// ── Stat card ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  label: string
  value: number | string | undefined
  sub?: string
  accent: string   // Tailwind bg + text classes
  loading?: boolean
  onClick?: () => void
}

function StatCard({ label, value, sub, accent, loading, onClick }: StatCardProps) {
  return (
    <button
      onClick={onClick}
      className={`card p-5 text-left w-full transition-shadow hover:shadow-md ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
    >
      <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg mb-3 ${accent}`}>
        <span className="text-base leading-none">
          {label === 'New Leads'     ? '📋' :
           label === 'Active Leads'  ? '✅' :
           label === 'Contacts'      ? '👥' :
           label === 'Inbox'         ? '✉️' :
           label === 'Schedule'      ? '📅' : '📊'}
        </span>
      </div>
      <p className="text-2xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
      {loading ? (
        <div className="h-7 w-12 bg-gray-100 rounded mt-1 animate-pulse" />
      ) : (
        <p className="text-2xl font-bold text-brand-navy mt-1">{value ?? '—'}</p>
      )}
      {sub && <p className="text-2xs text-gray-400 mt-0.5">{sub}</p>}
    </button>
  )
}

// ── Recent leads table ────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function LeadRow({ lead, onClick }: { lead: Lead; onClick: () => void }) {
  return (
    <tr className="hover:bg-gray-50 cursor-pointer" onClick={onClick}>
      <td className="py-2.5 px-4">
        <p className="text-sm font-medium text-brand-navy">{lead.name}</p>
        <p className="text-2xs text-gray-400">{lead.email ?? lead.phone ?? '—'}</p>
      </td>
      <td className="py-2.5 px-4 text-2xs text-gray-500">{lead.source ?? '—'}</td>
      <td className="py-2.5 px-4">
        {lead.leadTypeKey
          ? <span className="badge badge-inactive capitalize">{lead.leadTypeKey}</span>
          : <span className="text-gray-300 text-2xs">—</span>}
      </td>
      <td className="py-2.5 px-4 text-2xs text-gray-400 whitespace-nowrap">{fmtDate(lead.receivedAt)}</td>
    </tr>
  )
}

function ContactRow({ contact, onClick }: { contact: Contact; onClick: () => void }) {
  const name = contact.displayAs === 'company' && contact.company ? contact.company : contact.name
  const initials = name.split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')

  return (
    <tr className="hover:bg-gray-50 cursor-pointer" onClick={onClick}>
      <td className="py-2.5 px-4">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-primary-light text-primary text-2xs font-semibold flex items-center justify-center shrink-0">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-brand-navy truncate">{name}</p>
            {contact.company && contact.displayAs !== 'company' && (
              <p className="text-2xs text-gray-400 truncate">{contact.company}</p>
            )}
          </div>
        </div>
      </td>
      <td className="py-2.5 px-4 text-2xs text-gray-500 truncate max-w-[140px]">{contact.email ?? '—'}</td>
      <td className="py-2.5 px-4">
        {contact.status
          ? <span className="badge badge-active capitalize">{contact.status}</span>
          : <span className="text-gray-300 text-2xs">—</span>}
      </td>
      <td className="py-2.5 px-4 text-2xs text-gray-400 whitespace-nowrap">{fmtDate(contact.createdAt)}</td>
    </tr>
  )
}

// ── Placeholder card ──────────────────────────────────────────────────────────

function PlaceholderCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="card p-6 flex flex-col items-center justify-center min-h-[140px] text-center">
      <p className="text-sm font-medium text-gray-400">{title}</p>
      <p className="text-2xs text-gray-300 mt-1">{description}</p>
    </div>
  )
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate = useNavigate()

  // Stats — one query per status bucket
  const { data: newLeadsData,    isLoading: lNew  } = useLeads({ workflowStatus: 'new',    from: 0, to: 1 })
  const { data: activeLeadsData, isLoading: lActive } = useLeads({ workflowStatus: 'active', from: 0, to: 1 })
  const { data: contactsData,    isLoading: lContacts } = useContacts({ from: 0, to: 1 })

  // Recent records
  const { data: recentLeads }    = useLeads({ from: 0, to: 8, orderBy: 'received_at', asc: false })
  const { data: recentContacts } = useContacts({ from: 0, to: 8, orderBy: 'created_at', asc: false })

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-base font-semibold text-brand-navy">Dashboard</h1>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <StatCard
          label="New Leads"
          value={newLeadsData?.total}
          sub="awaiting response"
          accent="bg-indigo-50 text-indigo-500"
          loading={lNew}
          onClick={() => navigate('/leads?workflowStatus=new')}
        />
        <StatCard
          label="Active Leads"
          value={activeLeadsData?.total}
          sub="in progress"
          accent="bg-green-50 text-green-600"
          loading={lActive}
          onClick={() => navigate('/leads?workflowStatus=active')}
        />
        <StatCard
          label="Contacts"
          value={contactsData?.total}
          sub="total"
          accent="bg-blue-50 text-blue-500"
          loading={lContacts}
          onClick={() => navigate('/contacts')}
        />
        <StatCard
          label="Inbox"
          value="—"
          sub="coming soon"
          accent="bg-cyan-50 text-cyan-500"
        />
        <StatCard
          label="Schedule"
          value="—"
          sub="coming soon"
          accent="bg-amber-50 text-amber-500"
        />
      </div>

      {/* Two-column content area */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Recent leads */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <h2 className="text-xs font-semibold text-brand-navy">Recent leads</h2>
            <button
              className="text-2xs text-primary hover:underline"
              onClick={() => navigate('/leads')}
            >
              View all
            </button>
          </div>
          {(recentLeads?.items ?? []).length === 0 ? (
            <p className="text-sm text-gray-400 p-6 text-center">No leads yet.</p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100 text-2xs font-semibold text-gray-400 uppercase tracking-wide">
                  <th className="text-left px-4 py-2">Name</th>
                  <th className="text-left px-4 py-2">Source</th>
                  <th className="text-left px-4 py-2">Type</th>
                  <th className="text-left px-4 py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {(recentLeads?.items ?? []).map((lead) => (
                  <LeadRow
                    key={lead.id}
                    lead={lead}
                    onClick={() => navigate(`/leads/${lead.id}`)}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Recent contacts */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <h2 className="text-xs font-semibold text-brand-navy">Recent contacts</h2>
            <button
              className="text-2xs text-primary hover:underline"
              onClick={() => navigate('/contacts')}
            >
              View all
            </button>
          </div>
          {(recentContacts?.items ?? []).length === 0 ? (
            <p className="text-sm text-gray-400 p-6 text-center">No contacts yet.</p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100 text-2xs font-semibold text-gray-400 uppercase tracking-wide">
                  <th className="text-left px-4 py-2">Name</th>
                  <th className="text-left px-4 py-2">Email</th>
                  <th className="text-left px-4 py-2">Status</th>
                  <th className="text-left px-4 py-2">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {(recentContacts?.items ?? []).map((contact) => (
                  <ContactRow
                    key={contact.id}
                    contact={contact}
                    onClick={() => navigate(`/contacts/${contact.id}`)}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Inbox placeholder */}
        <PlaceholderCard
          title="Unread Inbox"
          description="Email and chat inbox — backend endpoint coming soon"
        />

        {/* Schedule placeholder */}
        <PlaceholderCard
          title="Today's Schedule"
          description="Activities due today — backend endpoint coming soon"
        />
      </div>
    </div>
  )
}
