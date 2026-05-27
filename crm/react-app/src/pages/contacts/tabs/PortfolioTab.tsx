import { useState, useMemo } from 'react'
import { portfolioApi } from '@/api/portfolioClient'
import { socialApi } from '@/api/socialClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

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
  createdAt?: string
  updatedAt?: string
}

interface ListingDetail {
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

type UiStatus = 'Interested' | 'Go Tour' | 'Toured' | 'Contracted' | 'Not Interested'

const UI_STATUSES: UiStatus[] = ['Interested', 'Go Tour', 'Toured', 'Contracted', 'Not Interested']

const STATUS_COLORS: Record<UiStatus, string> = {
  'Interested':     'bg-blue-100 text-blue-700',
  'Go Tour':        'bg-amber-100 text-amber-700',
  'Toured':         'bg-purple-100 text-purple-700',
  'Contracted':     'bg-green-100 text-green-700',
  'Not Interested': 'bg-gray-100 text-gray-500',
}

function toApiStatus(ui: UiStatus): string {
  return ui.toLowerCase().replace(/ /g, '_')
}

function toUiStatus(api: string): UiStatus {
  const map: Record<string, UiStatus> = {
    interested:     'Interested',
    go_tour:        'Go Tour',
    toured:         'Toured',
    contracted:     'Contracted',
    not_interested: 'Not Interested',
  }
  return map[api] ?? 'Interested'
}

function fmtPrice(n: number | null) {
  if (!n) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
}

interface Props {
  contactId: string
  contactEmail?: string | null
}

export default function PortfolioTab({ contactId, contactEmail }: Props) {
  const qc = useQueryClient()
  const [filter, setFilter] = useState<UiStatus | 'All'>('All')

  const { data: account, isLoading: loadingAccount } = useQuery({
    queryKey: ['portfolio-account', contactId],
    queryFn: () => portfolioApi.get<PortfolioAccount | null>(`/accounts?contactId=${contactId}`),
    enabled: !!contactId,
  })

  const { data: savedRows = [], isLoading: loadingSaved } = useQuery({
    queryKey: ['portfolio-saved', account?.id],
    queryFn: () => portfolioApi.get<SavedListingRow[]>(`/saved-listings?accountId=${account!.id}`),
    enabled: !!account?.id,
  })

  const listingIds = useMemo(() => savedRows.map((r) => r.listingId), [savedRows])

  const { data: listingDetails = [] } = useQuery({
    queryKey: ['listing-details-batch', listingIds],
    queryFn: () =>
      Promise.all(listingIds.map((lid) => socialApi.get<ListingDetail>(`/listings/${lid}`))),
    enabled: listingIds.length > 0,
  })

  const detailById = useMemo(() => {
    const m: Record<string, ListingDetail> = {}
    for (const d of listingDetails) if (d) m[d.id] = d
    return m
  }, [listingDetails])

  const rows = useMemo(
    () => savedRows.map((r) => ({ row: r, detail: detailById[r.listingId] ?? null, uiStatus: toUiStatus(r.status) })),
    [savedRows, detailById],
  )

  const counts = useMemo(() => {
    const c: Partial<Record<UiStatus, number>> = {}
    for (const { uiStatus } of rows) c[uiStatus] = (c[uiStatus] ?? 0) + 1
    return c
  }, [rows])

  const filtered = filter === 'All' ? rows : rows.filter((r) => r.uiStatus === filter)

  const updateStatus = useMutation({
    mutationFn: ({ rowId, uiStatus }: { rowId: string; uiStatus: UiStatus }) =>
      portfolioApi.patch(`/saved-listings/${rowId}`, { status: toApiStatus(uiStatus) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['portfolio-saved', account?.id] }),
  })

  if (loadingAccount || loadingSaved) {
    return <div className="p-6 text-sm text-gray-400">Loading portfolio…</div>
  }

  if (!account) {
    return (
      <div className="p-6 flex flex-col items-center justify-center h-40 gap-2 text-center">
        <p className="text-sm text-gray-400">No portfolio account linked to this contact.</p>
        {contactEmail && (
          <p className="text-2xs text-gray-300">Looking for: {contactEmail}</p>
        )}
      </div>
    )
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-brand-navy">Saved Listings</h2>
        <span className="text-2xs text-gray-400">{savedRows.length} saved</span>
      </div>

      {/* Status filter chips */}
      {rows.length > 0 && (
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <button
            onClick={() => setFilter('All')}
            className={`px-3 py-1 rounded-full text-2xs font-medium transition-colors ${
              filter === 'All' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
            }`}
          >
            All ({rows.length})
          </button>
          {UI_STATUSES.filter((s) => counts[s]).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1 rounded-full text-2xs font-medium transition-colors ${
                filter === s ? 'bg-primary text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              {s} ({counts[s]})
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="flex items-center justify-center h-32 text-sm text-gray-400">
          {rows.length === 0 ? 'No saved listings.' : `No listings with status "${filter}".`}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left py-2 px-3 font-medium text-gray-500 w-12"></th>
                <th className="text-left py-2 px-3 font-medium text-gray-500">Address</th>
                <th className="text-right py-2 px-3 font-medium text-gray-500">Price</th>
                <th className="text-center py-2 px-3 font-medium text-gray-500">Bd</th>
                <th className="text-center py-2 px-3 font-medium text-gray-500">Ba</th>
                <th className="text-right py-2 px-3 font-medium text-gray-500">Sqft</th>
                <th className="text-left py-2 px-3 font-medium text-gray-500">Portfolio Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ row, detail, uiStatus }) => (
                <tr key={row.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="py-2 px-3">
                    <div className="w-10 h-7 rounded overflow-hidden bg-gray-100 flex-shrink-0">
                      {detail?.photos[0] ? (
                        <img src={detail.photos[0]} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300 text-base">🏠</div>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-3">
                    {detail ? (
                      <>
                        <p className="font-medium text-brand-navy">{detail.address}</p>
                        <p className="text-2xs text-gray-400">{detail.city}, {detail.state} {detail.zip}</p>
                      </>
                    ) : (
                      <span className="text-gray-400 italic">#{row.listingId.slice(-8)}</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-medium text-brand-navy">{fmtPrice(detail?.price ?? null)}</td>
                  <td className="py-2 px-3 text-center text-gray-600">{detail?.beds ?? '—'}</td>
                  <td className="py-2 px-3 text-center text-gray-600">{detail?.baths ?? '—'}</td>
                  <td className="py-2 px-3 text-right text-gray-600">{detail?.sqft ? detail.sqft.toLocaleString() : '—'}</td>
                  <td className="py-2 px-3">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-2xs font-medium whitespace-nowrap ${STATUS_COLORS[uiStatus]}`}>
                        {uiStatus}
                      </span>
                      <select
                        className="input text-2xs py-0.5 px-1.5 min-w-[110px]"
                        value={uiStatus}
                        onChange={(e) => updateStatus.mutate({ rowId: row.id, uiStatus: e.target.value as UiStatus })}
                        disabled={updateStatus.isPending}
                      >
                        {UI_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
