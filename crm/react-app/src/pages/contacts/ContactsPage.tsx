import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useContacts, useContactStatusDefs, useUpdateContactStatus } from '@/hooks/useContacts'
import ClientBoard from '@/components/contacts/ClientBoard'
import type { Contact, ContactListParams } from '@/types/contacts'

const PAGE_SIZE = 50

type ViewMode = 'table' | 'board'

function scoreColor(score: number): string {
  if (score >= 70) return 'text-green-600 bg-green-50'
  if (score >= 40) return 'text-yellow-600 bg-yellow-50'
  return 'text-red-500 bg-red-50'
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function Avatar({ name }: { name: string }) {
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary-light text-primary text-2xs font-semibold shrink-0">
      {initials}
    </span>
  )
}

export default function ContactsPage() {
  const navigate = useNavigate()
  const [view,   setView]   = useState<ViewMode>('table')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page,   setPage]   = useState(0)
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const handleSearch = useCallback((val: string) => {
    setSearch(val)
    setPage(0)
    clearTimeout((handleSearch as { _t?: ReturnType<typeof setTimeout> })._t)
    ;(handleSearch as { _t?: ReturnType<typeof setTimeout> })._t = setTimeout(
      () => setDebouncedSearch(val),
      300,
    )
  }, [])

  const tableParams: ContactListParams = {
    from:    page * PAGE_SIZE,
    to:      PAGE_SIZE,
    search:  debouncedSearch || undefined,
    status:  status || undefined,
    orderBy: 'created_at',
    asc:     false,
  }

  const boardParams: ContactListParams = {
    from:    0,
    to:      1000,
    search:  debouncedSearch || undefined,
    status:  status || undefined,
    orderBy: 'created_at',
    asc:     false,
  }

  const { data, isLoading, isError } = useContacts(view === 'board' ? boardParams : tableParams)
  const { data: statusDefs = [] }    = useContactStatusDefs()
  const updateStatus                 = useUpdateContactStatus()

  const contacts = data?.items ?? []
  const total    = data?.total ?? 0
  const pages    = Math.ceil(total / PAGE_SIZE)

  function handleChangeStatus(contactId: string, status: string | null) {
    updateStatus.mutate({ ids: [contactId], status: status ?? '' })
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white">
        <div>
          <h1 className="text-base font-semibold text-brand-navy">Contacts</h1>
          {total > 0 && <p className="text-2xs text-gray-400 mt-0.5">{total.toLocaleString()} total</p>}
        </div>
        <div className="flex items-center gap-2">
          {/* View toggle */}
          <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs">
            <button
              className={`px-3 py-1.5 font-medium transition-colors ${view === 'table' ? 'bg-primary text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}
              onClick={() => setView('table')}
              title="Table view"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>
              </svg>
            </button>
            <button
              className={`px-3 py-1.5 font-medium transition-colors border-l border-gray-200 ${view === 'board' ? 'bg-primary text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}
              onClick={() => setView('board')}
              title="Board view"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <rect x="3" y="3" width="5" height="18" rx="1"/><rect x="10" y="3" width="5" height="12" rx="1"/><rect x="17" y="3" width="5" height="15" rx="1"/>
              </svg>
            </button>
          </div>
          <button
            className="btn-primary"
            onClick={() => navigate('/contacts/new')}
          >
            + New contact
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 px-6 py-3 bg-white border-b border-gray-100">
        <input
          type="search"
          className="input max-w-xs"
          placeholder="Search name, email, phone…"
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
        <select
          className="input w-40"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(0) }}
        >
          <option value="">All statuses</option>
          {statusDefs.map((s) => (
            <option key={s.id} value={s.key}>{s.name}</option>
          ))}
        </select>
      </div>

      {/* Content */}
      {isError ? (
        <div className="flex items-center justify-center h-40 text-sm text-red-500">
          Failed to load contacts.
        </div>
      ) : isLoading && contacts.length === 0 ? (
        <div className="flex items-center justify-center h-40 text-sm text-gray-400">
          Loading…
        </div>
      ) : view === 'board' ? (
        <div className="flex-1 overflow-auto bg-gray-50">
          {contacts.length === 0 ? (
            <div className="flex items-center justify-center h-40 text-sm text-gray-400">
              No contacts found.
            </div>
          ) : (
            <ClientBoard
              contacts={contacts}
              statusDefs={statusDefs}
              onChangeStatus={handleChangeStatus}
              onClickContact={(c) => navigate(`/contacts/${c.id}`)}
            />
          )}
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-auto">
            {contacts.length === 0 ? (
              <div className="flex items-center justify-center h-40 text-sm text-gray-400">
                No contacts found.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="sticky top-0 bg-gray-50 border-b border-gray-100 text-2xs font-semibold text-gray-500 uppercase tracking-wide">
                    <th className="text-left px-6 py-2.5">Name</th>
                    <th className="text-left px-4 py-2.5">Email</th>
                    <th className="text-left px-4 py-2.5">Phone</th>
                    <th className="text-left px-4 py-2.5">Status</th>
                    <th className="text-left px-4 py-2.5">Types</th>
                    <th className="text-right px-4 py-2.5">Score</th>
                    <th className="text-left px-4 py-2.5">Last contact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {contacts.map((c) => (
                    <ContactRow key={c.id} contact={c} onClick={() => navigate(`/contacts/${c.id}`)} />
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination — table only */}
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
        </>
      )}
    </div>
  )
}

function ContactRow({ contact: c, onClick }: { contact: Contact; onClick: () => void }) {
  const displayName = c.displayAs === 'company' && c.company ? c.company : c.name

  return (
    <tr className="hover:bg-gray-50 cursor-pointer transition-colors" onClick={onClick}>
      <td className="px-6 py-3">
        <div className="flex items-center gap-2.5">
          <Avatar name={displayName} />
          <div className="min-w-0">
            <p className="font-medium text-brand-navy truncate">{displayName}</p>
            {c.displayAs !== 'company' && c.company && (
              <p className="text-2xs text-gray-400 truncate">{c.company}</p>
            )}
          </div>
        </div>
      </td>
      <td className="px-4 py-3 text-gray-600 truncate max-w-[200px]">
        {c.email ?? <span className="text-gray-300">—</span>}
      </td>
      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
        {c.phone1 ? (
          <span>
            {c.phone1}
            {c.phone1Type && <span className="ml-1 text-2xs text-gray-400">({c.phone1Type})</span>}
          </span>
        ) : (
          <span className="text-gray-300">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        {c.status ? (
          <span className="badge badge-active capitalize">{c.status}</span>
        ) : (
          <span className="text-gray-300 text-2xs">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1">
          {c.types.slice(0, 3).map((t) => (
            <span key={t} className="badge badge-inactive">{t}</span>
          ))}
          {c.types.length > 3 && (
            <span className="badge badge-inactive">+{c.types.length - 3}</span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        <span className={`inline-flex items-center justify-center w-8 h-5 rounded text-2xs font-semibold ${scoreColor(c.score)}`}>
          {c.score}
        </span>
      </td>
      <td className="px-4 py-3 text-gray-400 whitespace-nowrap text-2xs">
        {fmtDate(c.lastContact)}
      </td>
    </tr>
  )
}
