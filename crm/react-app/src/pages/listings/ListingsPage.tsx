import { useState, useCallback } from 'react'
import { socialApi } from '@/api/socialClient'
import { useQuery } from '@tanstack/react-query'
import TourPane from '@/components/listings/TourPane'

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

interface ListingFilters {
  priceMin?: number
  priceMax?: number
  beds?: number
  baths?: number
  type?: string
  city?: string
  status?: string
  page?: number
  limit?: number
}

function useListings(filters: ListingFilters) {
  const p = new URLSearchParams()
  if (filters.priceMin) p.set('priceMin', String(filters.priceMin))
  if (filters.priceMax) p.set('priceMax', String(filters.priceMax))
  if (filters.beds)     p.set('beds',     String(filters.beds))
  if (filters.baths)    p.set('baths',    String(filters.baths))
  if (filters.type)     p.set('type',     filters.type)
  if (filters.city)     p.set('city',     filters.city)
  if (filters.status)   p.set('status',   filters.status)
  p.set('page',  String(filters.page  ?? 1))
  p.set('limit', String(filters.limit ?? 24))

  return useQuery({
    queryKey: ['listings', filters],
    queryFn: () => socialApi.get<{ items: Listing[]; total: number }>(`/listings?${p}`),
    placeholderData: (prev) => prev,
  })
}

function fmtPrice(n: number | null) {
  if (!n) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
}

const PROPERTY_TYPES = ['Single Family', 'Condo', 'Townhouse', 'Multi-Family', 'Land', 'Commercial']
const LISTING_STATUSES = ['Active', 'Pending', 'Sold', 'Off Market']

export default function ListingsPage() {
  const [search,   setSearch]   = useState('')
  const [priceMax, setPriceMax] = useState('')
  const [beds,     setBeds]     = useState('')
  const [baths,    setBaths]    = useState('')
  const [type,     setType]     = useState('')
  const [status,   setStatus]   = useState('')
  const [page,     setPage]     = useState(1)
  const [selected, setSelected] = useState<Listing | null>(null)
  const [selIds,   setSelIds]   = useState<Set<string>>(new Set())
  const [tourOpen, setTourOpen] = useState(false)

  function toggleSel(id: string) {
    setSelIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const handleSearch = useCallback((val: string) => {
    setSearch(val); setPage(1)
  }, [])

  const filters: ListingFilters = {
    city:     search || undefined,
    priceMax: priceMax ? Number(priceMax) : undefined,
    beds:     beds     ? Number(beds)     : undefined,
    baths:    baths    ? Number(baths)    : undefined,
    type:     type     || undefined,
    status:   status   || undefined,
    page, limit: 24,
  }

  const { data, isLoading, isError } = useListings(filters)
  const listings = data?.items ?? []
  const total    = data?.total ?? 0
  const pages    = Math.ceil(total / 24)

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white">
        <div>
          <h1 className="text-base font-semibold text-brand-navy">Listings</h1>
          {total > 0 && <p className="text-2xs text-gray-400 mt-0.5">{total.toLocaleString()} properties</p>}
        </div>
        <div className="flex items-center gap-2">
          {selIds.size > 0 && (
            <>
              <span className="text-xs text-gray-500">{selIds.size} selected</span>
              <button className="btn-secondary text-xs" onClick={() => setSelIds(new Set())}>Clear</button>
              <button className="btn-primary text-xs" onClick={() => setTourOpen(true)}>
                🧭 Plan Tour
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 px-6 py-3 bg-white border-b border-gray-100 flex-wrap">
        <input
          className="input max-w-[160px]"
          placeholder="City…"
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
        <input
          type="number" className="input w-36"
          placeholder="Max price ($)"
          value={priceMax}
          onChange={(e) => { setPriceMax(e.target.value); setPage(1) }}
        />
        <select className="input w-24" value={beds} onChange={(e) => { setBeds(e.target.value); setPage(1) }}>
          <option value="">Beds</option>
          {[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}+</option>)}
        </select>
        <select className="input w-24" value={baths} onChange={(e) => { setBaths(e.target.value); setPage(1) }}>
          <option value="">Baths</option>
          {[1,2,3,4].map((n) => <option key={n} value={n}>{n}+</option>)}
        </select>
        <select className="input w-36" value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}>
          <option value="">All types</option>
          {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className="input w-32" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
          <option value="">All statuses</option>
          {LISTING_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-auto p-6">
        {isError ? (
          <p className="text-sm text-red-500">Failed to load listings.</p>
        ) : isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="card h-56 bg-gray-100 animate-pulse" />
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div className="flex items-center justify-center h-40 text-sm text-gray-400">No listings found.</div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
              {listings.map((l) => {
                const isSel = selIds.has(l.id)
                return (
                  <div
                    key={l.id}
                    className={`card overflow-hidden cursor-pointer hover:shadow-md transition-shadow ${isSel ? 'ring-2 ring-primary' : ''}`}
                    onClick={() => setSelected(l)}
                  >
                    <div className="aspect-video bg-gray-100 relative">
                      {l.photos[0] ? (
                        <img src={l.photos[0]} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300 text-3xl">🏠</div>
                      )}
                      {/* Select checkbox */}
                      <label
                        className="absolute top-2 right-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSel}
                          onChange={() => toggleSel(l.id)}
                          className="w-4 h-4 rounded accent-primary cursor-pointer"
                        />
                      </label>
                      {l.status && (
                        <span className={`absolute top-2 left-2 px-2 py-0.5 rounded text-2xs font-medium ${
                          l.status === 'Active'  ? 'bg-green-500 text-white' :
                          l.status === 'Pending' ? 'bg-amber-500 text-white' :
                          l.status === 'Sold'    ? 'bg-gray-500 text-white'  : 'bg-gray-200 text-gray-600'
                        }`}>
                          {l.status}
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="text-sm font-bold text-brand-navy">{fmtPrice(l.price)}</p>
                      <p className="text-xs text-gray-600 truncate mt-0.5">{l.address}, {l.city}</p>
                      <div className="flex gap-3 mt-2 text-2xs text-gray-500">
                        {l.beds  && <span>{l.beds} bd</span>}
                        {l.baths && <span>{l.baths} ba</span>}
                        {l.sqft  && <span>{l.sqft.toLocaleString()} sqft</span>}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {pages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-6">
                <button className="btn-secondary py-1 px-3 text-xs disabled:opacity-40" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>‹ Prev</button>
                <span className="text-xs text-gray-500">{page} / {pages}</span>
                <button className="btn-secondary py-1 px-3 text-xs disabled:opacity-40" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next ›</button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Tour planner */}
      {tourOpen && (
        <TourPane
          allListings={listings}
          selectedIds={selIds}
          onClose={() => setTourOpen(false)}
          onSave={({ count, date }) => {
            setTourOpen(false)
            setSelIds(new Set())
            console.info(`[TourPane] Tour saved: ${count} stops on ${date}`)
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
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
