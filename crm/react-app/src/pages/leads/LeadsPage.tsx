import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLeads, useLeadStatusDefs, useLeadTypeDefs } from '@/hooks/useLeads'
import type { Lead, LeadListParams } from '@/types/leads'

const PAGE_SIZE = 50

const WORKFLOW_STATUSES = [
  { value: 'new',      label: 'New' },
  { value: 'active',   label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]

function workflowBadge(status: string) {
  switch (status) {
    case 'new':      return 'badge-new'
    case 'active':   return 'badge-active'
    case 'inactive': return 'badge-inactive'
    default:         return 'badge-inactive'
  }
}

function flagBadge(flag: string | null) {
  if (!flag) return null
  if (flag === 'hot') return <span className="badge badge-hot ml-1">Hot</span>
  return <span className="badge badge-inactive ml-1 capitalize">{flag}</span>
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

function fmtCurrency(n: number | null) {
  if (!n) return null
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
}

export default function LeadsPage() {
  const navigate = useNavigate()
  const [search,         setSearch]         = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [workflowStatus, setWorkflowStatus] = useState('')
  const [leadStatus,     setLeadStatus]     = useState('')
  const [leadType,       setLeadType]       = useState('')
  const [page,           setPage]           = useState(0)

  const handleSearch = useCallback((val: string) => {
    setSearch(val)
    setPage(0)
    clearTimeout((handleSearch as { _t?: ReturnType<typeof setTimeout> })._t)
    ;(handleSearch as { _t?: ReturnType<typeof setTimeout> })._t = setTimeout(
      () => setDebouncedSearch(val),
      300,
    )
  }, [])

  const params: LeadListParams = {
    from:           page * PAGE_SIZE,
    to:             PAGE_SIZE,
    search:         debouncedSearch || undefined,
    workflowStatus: workflowStatus  || undefined,
    leadStatus:     leadStatus      || undefined,
    leadType:       leadType        || undefined,
    orderBy:        'received_at',
    asc:            false,
  }

  const { data, isLoading, isError } = useLeads(params)
  const { data: statusDefs = [] }    = useLeadStatusDefs()
  const { data: typeDefs   = [] }    = useLeadTypeDefs()

  const leads = data?.items ?? []
  const total = data?.total ?? 0
  const pages = Math.ceil(total / PAGE_SIZE)

  function resetFilters() {
    setSearch(''); setDebouncedSearch(''); setWorkflowStatus('')
    setLeadStatus(''); setLeadType(''); setPage(0)
  }

  const hasFilters = !!(debouncedSearch || workflowStatus || leadStatus || leadType)

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white">
        <div>
          <h1 className="text-base font-semibold text-brand-navy">Leads</h1>
          {total > 0 && <p className="text-2xs text-gray-400 mt-0.5">{total.toLocaleString()} total</p>}
        </div>
        <button className="btn-primary" onClick={() => navigate('/leads/new')}>
          + New lead
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 px-6 py-3 bg-white border-b border-gray-100 flex-wrap">
        <input
          type="search"
          className="input max-w-xs"
          placeholder="Search name, email, phone…"
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
        <select
          className="input w-36"
          value={workflowStatus}
          onChange={(e) => { setWorkflowStatus(e.target.value); setPage(0) }}
        >
          <option value="">All statuses</option>
          {WORKFLOW_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        {statusDefs.length > 0 && (
          <select
            className="input w-40"
            value={leadStatus}
            onChange={(e) => { setLeadStatus(e.target.value); setPage(0) }}
          >
            <option value="">All lead statuses</option>
            {statusDefs.map((s) => (
              <option key={s.id} value={s.key}>{s.name}</option>
            ))}
          </select>
        )}
        {typeDefs.length > 0 && (
          <select
            className="input w-36"
            value={leadType}
            onChange={(e) => { setLeadType(e.target.value); setPage(0) }}
          >
            <option value="">All types</option>
            {typeDefs.map((t) => (
              <option key={t.id} value={t.key}>{t.name}</option>
            ))}
          </select>
        )}
        {hasFilters && (
          <button className="btn-ghost text-xs" onClick={resetFilters}>Clear</button>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {isError ? (
          <div className="flex items-center justify-center h-40 text-sm text-red-500">
            Failed to load leads.
          </div>
        ) : isLoading && leads.length === 0 ? (
          <div className="flex items-center justify-center h-40 text-sm text-gray-400">Loading…</div>
        ) : leads.length === 0 ? (
          <div className="flex items-center justify-center h-40 text-sm text-gray-400">No leads found.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="sticky top-0 bg-gray-50 border-b border-gray-100 text-2xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="text-left px-6 py-2.5">Lead</th>
                <th className="text-left px-4 py-2.5">Contact</th>
                <th className="text-left px-4 py-2.5">Source</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th className="text-left px-4 py-2.5">Type</th>
                <th className="text-left px-4 py-2.5">Referral</th>
                <th className="text-left px-4 py-2.5">Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {leads.map((lead) => (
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

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-between px-6 py-3 border-t border-gray-100 bg-white text-xs text-gray-500">
          <span>
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total.toLocaleString()}
          </span>
          <div className="flex gap-1">
            <button
              className="btn-secondary py-1 px-2 text-2xs disabled:opacity-40"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              ‹ Prev
            </button>
            <button
              className="btn-secondary py-1 px-2 text-2xs disabled:opacity-40"
              disabled={page >= pages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              Next ›
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function LeadRow({ lead, onClick }: { lead: Lead; onClick: () => void }) {
  return (
    <tr className="hover:bg-gray-50 cursor-pointer transition-colors" onClick={onClick}>
      {/* Lead name + message preview */}
      <td className="px-6 py-3">
        <div className="flex items-start gap-2.5">
          <div className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-500 flex items-center justify-center text-2xs font-semibold shrink-0 mt-0.5">
            {lead.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-brand-navy flex items-center">
              {lead.name}
              {flagBadge(lead.leadFlag)}
            </p>
            {lead.message && (
              <p className="text-2xs text-gray-400 truncate max-w-[220px]">{lead.message}</p>
            )}
          </div>
        </div>
      </td>

      {/* Contact info */}
      <td className="px-4 py-3">
        <p className="text-gray-600 truncate max-w-[160px]">{lead.email ?? <span className="text-gray-300">—</span>}</p>
        {lead.phone && <p className="text-2xs text-gray-400">{lead.phone}</p>}
      </td>

      {/* Source */}
      <td className="px-4 py-3 text-gray-600">
        {lead.source ?? <span className="text-gray-300">—</span>}
      </td>

      {/* Status */}
      <td className="px-4 py-3">
        <span className={`badge ${workflowBadge(lead.status)} capitalize`}>{lead.status}</span>
        {lead.leadStatusKey && (
          <p className="text-2xs text-gray-400 mt-0.5">{lead.leadStatusKey}</p>
        )}
      </td>

      {/* Type */}
      <td className="px-4 py-3">
        {lead.leadTypeKey
          ? <span className="badge badge-inactive capitalize">{lead.leadTypeKey}</span>
          : <span className="text-gray-300">—</span>
        }
      </td>

      {/* Referral */}
      <td className="px-4 py-3 text-gray-600">
        {fmtCurrency(lead.referralAmount) ?? <span className="text-gray-300">—</span>}
      </td>

      {/* Received */}
      <td className="px-4 py-3 text-gray-400 text-2xs whitespace-nowrap">
        {fmtDate(lead.receivedAt)}
      </td>
    </tr>
  )
}
