import { useState, useMemo } from 'react'
import { portfolioApi } from '@/api/portfolioClient'
import { socialApi } from '@/api/socialClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import TourPane from '@/components/listings/TourPane'

// ── Types ────────────────────────────────────────────────────────────────────

interface Listing {
  id: string
  address: string
  city: string
  state: string
  zip: string
  price: number | null
  beds: number | null
  baths: number | null
  sqft: number | null
  type: string | null
  status: string | null
  photos: string[]
  mlsId: string | null
}

interface PortfolioAccount {
  id: string
  contactId?: string
  email?: string
  name?: string
}

interface SavedListingRow {
  id: string
  accountId: string
  listingId: string
  status: string
}

interface SavedSearch {
  id: string
  name: string
  criteria: {
    priceMax?: number
    beds?: number
    baths?: number
    types?: string[]
  }
}

type UiStatus = 'Interested' | 'Go Tour' | 'Toured' | 'Contracted' | 'Not Interested'
type SortKey  = 'address' | 'price' | 'beds' | 'baths' | 'sqft' | 'type'

const UI_STATUSES: UiStatus[] = ['Interested', 'Go Tour', 'Toured', 'Contracted', 'Not Interested']

const STATUS_CHIP: Record<UiStatus, string> = {
  'Interested':     'bg-blue-100 text-blue-700',
  'Go Tour':        'bg-amber-100 text-amber-700',
  'Toured':         'bg-purple-100 text-purple-700',
  'Contracted':     'bg-green-100 text-green-700',
  'Not Interested': 'bg-gray-100 text-gray-500',
}

const PROPERTY_TYPES = ['Single Family', 'Condo', 'Townhouse', 'Multi-Family', 'Land', 'Commercial']
const PAGE_SIZE = 20

function toApiStatus(ui: UiStatus) { return ui.toLowerCase().replace(/ /g, '_') }
function fromApiStatus(api: string): UiStatus {
  const m: Record<string, UiStatus> = {
    interested: 'Interested', go_tour: 'Go Tour', toured: 'Toured',
    contracted: 'Contracted', not_interested: 'Not Interested',
  }
  return m[api] ?? 'Interested'
}
function fmtPrice(n: number | null) {
  if (!n) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
}

// ── Hooks ────────────────────────────────────────────────────────────────────

function usePortfolioAccount(contactId: string) {
  return useQuery({
    queryKey: ['portfolio-account', contactId],
    queryFn: () => portfolioApi.get<PortfolioAccount | null>(`/accounts?contactId=${contactId}`),
    enabled: !!contactId,
  })
}

function useSavedListingRows(accountId: string | undefined) {
  return useQuery({
    queryKey: ['portfolio-saved', accountId],
    queryFn: () => portfolioApi.get<SavedListingRow[]>(`/saved-listings?accountId=${accountId}`),
    enabled: !!accountId,
  })
}

function useSavedSearches(accountId: string | undefined) {
  return useQuery({
    queryKey: ['portfolio-searches', accountId],
    queryFn: () => portfolioApi.get<SavedSearch[]>(`/saved-searches?accountId=${accountId}`),
    enabled: !!accountId,
  })
}

// ── Sort helper ──────────────────────────────────────────────────────────────

function sortListings(items: Listing[], key: SortKey, dir: 'asc' | 'desc') {
  const d = dir === 'asc' ? 1 : -1
  return [...items].sort((a, b) => {
    if (key === 'price') return d * ((a.price ?? 0) - (b.price ?? 0))
    if (key === 'beds')  return d * ((a.beds  ?? 0) - (b.beds  ?? 0))
    if (key === 'baths') return d * ((a.baths ?? 0) - (b.baths ?? 0))
    if (key === 'sqft')  return d * ((a.sqft  ?? 0) - (b.sqft  ?? 0))
    if (key === 'type')  return d * (a.type  ?? '').localeCompare(b.type  ?? '')
    return d * a.address.localeCompare(b.address)
  })
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SortTh({ col, label, sortKey, sortDir, onSort, align = 'left' }: {
  col: SortKey; label: string; sortKey: SortKey; sortDir: 'asc' | 'desc'
  onSort: (col: SortKey) => void; align?: 'left' | 'right' | 'center'
}) {
  const active = sortKey === col
  return (
    <th
      className={`px-3 py-2 text-2xs font-semibold text-gray-500 uppercase tracking-wide cursor-pointer select-none whitespace-nowrap bg-gray-50 sticky top-0 z-10 border-b border-gray-200 text-${align}`}
      onClick={() => onSort(col)}
    >
      {label}
      {active && <span className="ml-1 text-primary">{sortDir === 'asc' ? '↑' : '↓'}</span>}
    </th>
  )
}

function PflioCell({ value, onChange, disabled }: {
  value: UiStatus | null; onChange: (v: UiStatus) => void; disabled: boolean
}) {
  if (!value) return <span className="text-gray-300 text-xs">—</span>
  return (
    <select
      className={`text-2xs font-medium px-2 py-0.5 rounded-full border-0 cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary ${STATUS_CHIP[value]}`}
      value={value}
      onChange={(e) => onChange(e.target.value as UiStatus)}
      disabled={disabled}
      onClick={(e) => e.stopPropagation()}
    >
      {UI_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  )
}

// ── Save Search Modal ─────────────────────────────────────────────────────────

interface SaveSearchModalProps {
  accountId: string
  currentFilters: { priceMax: string; beds: string; baths: string; type: string }
  onClose: () => void
  onSaved: () => void
}

function SaveSearchModal({ accountId, currentFilters, onClose, onSaved }: SaveSearchModalProps) {
  const [title, setTitle] = useState('')
  const [alertOn, setAlertOn] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleSave() {
    if (!title.trim() || busy) return
    setBusy(true)
    try {
      const criteria = {
        priceMax: currentFilters.priceMax ? Number(currentFilters.priceMax) : undefined,
        beds:     currentFilters.beds     ? Number(currentFilters.beds)     : undefined,
        baths:    currentFilters.baths    ? Number(currentFilters.baths)    : undefined,
        types:    currentFilters.type     ? [currentFilters.type]           : undefined,
      }
      await portfolioApi.post('/saved-searches', {
        accountId, name: title.trim(), criteria, alertFreq: alertOn ? 'daily' : 'off',
      })
      onSaved()
      onClose()
    } catch {
      // save failed — let user retry
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-sm shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="bg-primary px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-bold text-white uppercase tracking-wide">Save Search</span>
          <button className="text-white/70 hover:text-white" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-2xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Title</label>
            <input
              className="input w-full"
              placeholder="Untitled Search"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer text-xs text-gray-700">
            <input type="checkbox" checked={alertOn} onChange={(e) => setAlertOn(e.target.checked)} className="rounded" />
            Activate email alert
          </label>
        </div>
        <div className="border-t border-gray-100 bg-gray-50 px-5 py-3 flex justify-end gap-2">
          <button className="btn-secondary text-xs" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary text-xs"
            disabled={!title.trim() || busy}
            onClick={handleSave}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

interface Props {
  contactId: string
  contactName?: string | null
}

export default function ListingsTab({ contactId, contactName }: Props) {
  const qc = useQueryClient()

  // Filters
  const [priceMax, setPriceMax] = useState('')
  const [beds,     setBeds]     = useState('')
  const [baths,    setBaths]    = useState('')
  const [type,     setType]     = useState('')
  const [page,     setPage]     = useState(1)

  // Sort
  const [sortKey, setSortKey] = useState<SortKey>('address')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  // Selection + overlays
  const [sel,       setSel]       = useState<Set<string>>(new Set())
  const [tourOpen,  setTourOpen]  = useState(false)
  const [saveOpen,  setSaveOpen]  = useState(false)
  const [selected,  setSelected]  = useState<Listing | null>(null)

  // Portfolio
  const { data: account } = usePortfolioAccount(contactId)
  const { data: savedRows = [] } = useSavedListingRows(account?.id)
  const { data: savedSearches = [] } = useSavedSearches(account?.id)

  const rowByListingId = useMemo(() => {
    const m: Record<string, SavedListingRow> = {}
    for (const r of savedRows) m[r.listingId] = r
    return m
  }, [savedRows])

  // Listings query
  const params = new URLSearchParams()
  if (priceMax) params.set('priceMax', priceMax)
  if (beds)     params.set('beds',     beds)
  if (baths)    params.set('baths',    baths)
  if (type)     params.set('type',     type)
  params.set('page',  String(page))
  params.set('limit', String(PAGE_SIZE))

  const { data: listingsData, isLoading, isError } = useQuery({
    queryKey: ['listings', { priceMax, beds, baths, type, page }],
    queryFn: () => socialApi.get<{ items: Listing[]; total: number }>(`/listings?${params}`),
    placeholderData: (prev) => prev,
  })

  const rawListings = listingsData?.items ?? []
  const total       = listingsData?.total ?? 0
  const pages       = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const listings = useMemo(
    () => sortListings(rawListings, sortKey, sortDir),
    [rawListings, sortKey, sortDir],
  )

  function toggleSort(col: SortKey) {
    if (sortKey === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortKey(col); setSortDir(col === 'address' ? 'asc' : 'desc') }
  }
  function toggleSel(id: string) {
    setSel((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  function toggleAll() {
    const ids = listings.map((l) => l.id)
    const allSel = ids.every((id) => sel.has(id))
    setSel(allSel ? new Set() : new Set([...sel, ...ids]))
  }

  // Portfolio status mutations
  const updateStatus = useMutation({
    mutationFn: async ({ listingId, uiStatus }: { listingId: string; uiStatus: UiStatus }) => {
      const existingRow = rowByListingId[listingId]
      if (existingRow) {
        return portfolioApi.patch(`/saved-listings/${existingRow.id}`, { status: toApiStatus(uiStatus) })
      }
      if (!account) return
      return portfolioApi.post('/saved-listings', {
        accountId: account.id, listingId, status: toApiStatus(uiStatus),
      })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['portfolio-saved', account?.id] }),
  })

  // Delete saved search
  const _deleteSavedSearch = useMutation({
    mutationFn: (id: string) => portfolioApi.delete(`/saved-searches/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['portfolio-searches', account?.id] }),
  })

  function applySearch(s: SavedSearch) {
    setPriceMax(s.criteria.priceMax ? String(s.criteria.priceMax) : '')
    setBeds(s.criteria.beds   ? String(s.criteria.beds)   : '')
    setBaths(s.criteria.baths ? String(s.criteria.baths)  : '')
    setType(s.criteria.types?.[0] ?? '')
    setPage(1)
  }

  const allSelected = listings.length > 0 && listings.every((l) => sel.has(l.id))
  const _selListings  = listings.filter((l) => sel.has(l.id))

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-6 py-3 border-b border-gray-100 bg-white flex-wrap flex-shrink-0">
        <input
          type="number" className="input w-32"
          placeholder="Max price ($)"
          value={priceMax}
          onChange={(e) => { setPriceMax(e.target.value); setPage(1) }}
        />
        <select className="input w-20" value={beds} onChange={(e) => { setBeds(e.target.value); setPage(1) }}>
          <option value="">Beds</option>
          {[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}+</option>)}
        </select>
        <select className="input w-20" value={baths} onChange={(e) => { setBaths(e.target.value); setPage(1) }}>
          <option value="">Baths</option>
          {[1,2,3].map((n) => <option key={n} value={n}>{n}+</option>)}
        </select>
        <select className="input w-36" value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}>
          <option value="">All types</option>
          {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>

        {/* Saved searches */}
        {savedSearches.length > 0 && (
          <select
            className="input w-40"
            defaultValue=""
            onChange={(e) => {
              const s = savedSearches.find((x) => x.id === e.target.value)
              if (s) applySearch(s)
              e.target.value = ''
            }}
          >
            <option value="" disabled>Saved searches…</option>
            {savedSearches.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}

        {account && (
          <button className="btn-secondary text-2xs px-2.5 py-1" onClick={() => setSaveOpen(true)}>
            ★ Save search
          </button>
        )}

        <span className="ml-auto text-2xs text-gray-400">{total.toLocaleString()} listings</span>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {isError ? (
          <p className="p-6 text-sm text-red-500">Failed to load listings.</p>
        ) : isLoading ? (
          <div className="p-6 space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-10 bg-gray-100 rounded animate-pulse" />
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div className="flex items-center justify-center h-40 text-sm text-gray-400">No listings found.</div>
        ) : (
          <table className="w-full text-xs border-separate border-spacing-0">
            <thead>
              <tr>
                <th className="px-3 py-2 bg-gray-50 border-b border-gray-200 sticky top-0 z-10 w-8">
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} className="rounded cursor-pointer accent-primary" />
                </th>
                <th className="px-2 py-2 bg-gray-50 border-b border-gray-200 sticky top-0 z-10 w-12" />
                <SortTh col="address" label="Address" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <SortTh col="price"   label="Price"   sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" />
                <SortTh col="beds"    label="Bd"      sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="center" />
                <SortTh col="baths"   label="Ba"      sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="center" />
                <SortTh col="sqft"    label="Sqft"    sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" />
                <SortTh col="type"    label="Type"    sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <th className="px-3 py-2 text-2xs font-semibold text-gray-500 uppercase tracking-wide bg-gray-50 border-b border-gray-200 sticky top-0 z-10 whitespace-nowrap">
                  MLS Status
                </th>
                <th className="px-3 py-2 text-2xs font-semibold text-gray-500 uppercase tracking-wide bg-gray-50 border-b border-gray-200 sticky top-0 z-10 whitespace-nowrap">
                  Portfolio
                </th>
              </tr>
            </thead>
            <tbody>
              {listings.map((l, i) => {
                const isSel     = sel.has(l.id)
                const pflioRow  = rowByListingId[l.id]
                const pflioStatus = pflioRow ? fromApiStatus(pflioRow.status) : null

                return (
                  <tr
                    key={l.id}
                    className={`border-b border-gray-50 hover:bg-gray-50 transition-colors ${isSel ? 'bg-primary/5' : i % 2 ? 'bg-gray-50/50' : ''}`}
                  >
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={isSel}
                        onChange={() => toggleSel(l.id)}
                        className="rounded cursor-pointer accent-primary"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="w-10 h-7 rounded overflow-hidden bg-gray-100 flex-shrink-0">
                        {l.photos[0] ? (
                          <img src={l.photos[0]} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-300 text-sm">🏠</div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 cursor-pointer" onClick={() => setSelected(l)}>
                      <p className="font-semibold text-brand-navy hover:text-primary transition-colors truncate max-w-[180px]">{l.address}</p>
                      <p className="text-2xs text-gray-400">{l.city}, {l.state}</p>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-brand-navy whitespace-nowrap">{fmtPrice(l.price)}</td>
                    <td className="px-3 py-2 text-center text-gray-600">{l.beds ?? '—'}</td>
                    <td className="px-3 py-2 text-center text-gray-600">{l.baths ?? '—'}</td>
                    <td className="px-3 py-2 text-right text-gray-600">{l.sqft ? l.sqft.toLocaleString() : '—'}</td>
                    <td className="px-3 py-2 text-gray-600 truncate max-w-[100px]">{l.type ?? '—'}</td>
                    <td className="px-3 py-2">
                      {l.status && (
                        <span className={`px-2 py-0.5 rounded text-2xs font-medium ${
                          l.status === 'Active'  ? 'bg-green-100 text-green-700' :
                          l.status === 'Pending' ? 'bg-amber-100 text-amber-700' :
                          l.status === 'Sold'    ? 'bg-gray-100 text-gray-600'   : 'bg-gray-100 text-gray-500'
                        }`}>
                          {l.status}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <PflioCell
                        value={pflioStatus}
                        onChange={(v) => updateStatus.mutate({ listingId: l.id, uiStatus: v })}
                        disabled={!account || updateStatus.isPending}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {pages > 1 && !isLoading && (
        <div className="flex items-center justify-center gap-2 py-3 border-t border-gray-100 flex-shrink-0">
          <button className="btn-secondary py-1 px-3 text-xs disabled:opacity-40" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>‹ Prev</button>
          <span className="text-xs text-gray-500">{page} / {pages}</span>
          <button className="btn-secondary py-1 px-3 text-xs disabled:opacity-40" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next ›</button>
        </div>
      )}

      {/* Bulk bar */}
      {sel.size > 0 && (
        <div className="flex items-center gap-3 px-6 py-3 bg-brand-navy border-t border-white/10 flex-shrink-0">
          <span className="text-xs text-white/70">{sel.size} selected</span>
          <button className="text-xs text-white/50 hover:text-white" onClick={() => setSel(new Set())}>Clear</button>
          <div className="ml-auto flex gap-2">
            <button className="btn-primary text-xs" onClick={() => setTourOpen(true)}>
              🧭 Plan Tour
            </button>
          </div>
        </div>
      )}

      {/* Save search modal */}
      {saveOpen && account && (
        <SaveSearchModal
          accountId={account.id}
          currentFilters={{ priceMax, beds, baths, type }}
          onClose={() => setSaveOpen(false)}
          onSaved={() => qc.invalidateQueries({ queryKey: ['portfolio-searches', account.id] })}
        />
      )}

      {/* Tour pane */}
      {tourOpen && (
        <TourPane
          allListings={listings}
          selectedIds={sel}
          contactName={contactName ?? undefined}
          onClose={() => setTourOpen(false)}
          onSave={({ count, date }) => {
            setTourOpen(false)
            setSel(new Set())
            console.info(`[ListingsTab] Tour saved: ${count} stops on ${date}`)
          }}
        />
      )}

      {/* Detail overlay */}
      {selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="aspect-video bg-gray-100">
              {selected.photos[0]
                ? <img src={selected.photos[0]} alt="" className="w-full h-full object-cover" />
                : <div className="w-full h-full flex items-center justify-center text-4xl text-gray-300">🏠</div>
              }
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xl font-bold text-brand-navy">{fmtPrice(selected.price)}</p>
                  <p className="text-sm text-gray-600 mt-0.5">{selected.address}, {selected.city}, {selected.state} {selected.zip}</p>
                </div>
                <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
              </div>
              <div className="flex gap-4 mt-3 text-sm text-gray-600">
                {selected.beds  && <span><strong>{selected.beds}</strong> beds</span>}
                {selected.baths && <span><strong>{selected.baths}</strong> baths</span>}
                {selected.sqft  && <span><strong>{selected.sqft.toLocaleString()}</strong> sqft</span>}
                {selected.type  && <span className="badge badge-inactive ml-auto">{selected.type}</span>}
              </div>
              {selected.mlsId && <p className="text-2xs text-gray-400 mt-2">MLS #{selected.mlsId}</p>}
              <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between">
                <span className="text-2xs text-gray-500">Portfolio status</span>
                <PflioCell
                  value={rowByListingId[selected.id] ? fromApiStatus(rowByListingId[selected.id].status) : null}
                  onChange={(v) => updateStatus.mutate({ listingId: selected.id, uiStatus: v })}
                  disabled={!account || updateStatus.isPending}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
