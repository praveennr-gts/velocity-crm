// SCAFFOLD — functional base for the Listings module.
// Design polish by Mike / Alex. Backend: GET /api/listings via vDotnetApi.
// Views: mine | company | mls | sold | contract | offline.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { vDotnetApi } from '../api/client';
import { TXT, TXTSUB, TXTNAME } from '../lib/constants';

// ── Types ──────────────────────────────────────────────────────────────────────

interface EsAddress { street?: string; city?: string; state?: string; stateAbbr?: string; zip?: string; }
interface EsPrice   { value?: number; }
interface EsFeatures { bedrooms?: number; bathsFull?: number; bathsCombined?: number; propertyType?: string; }
interface EsMedia   { thumbnail?: string; photos?: { url: string }[]; }
interface EsMeta    { marketStatus?: string; mlsId?: string; }
interface Listing   {
  id: string;
  address?: EsAddress;
  price?: EsPrice;
  features?: EsFeatures;
  media?: EsMedia;
  meta?: EsMeta;
  propertyType?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const fmtPrice = (v?: number) =>
  v ? '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—';

const fmtAddr = (a?: EsAddress) =>
  [a?.street, a?.city, a?.stateAbbr].filter(Boolean).join(', ') || '—';

const VIEWS = [
  { key: 'mine',     label: 'My Listings' },
  { key: 'company',  label: 'Company' },
  { key: 'mls',      label: 'MLS' },
  { key: 'sold',     label: 'Sold' },
  { key: 'contract', label: 'Under Contract' },
  { key: 'offline',  label: 'Offline' },
];

// ── Component ─────────────────────────────────────────────────────────────────

export default function Listings() {
  const navigate  = useNavigate();
  const [view, setView]   = useState('mine');
  const [search, setSearch] = useState('');
  const [page, setPage]   = useState(0);
  const PAGE = 20;

  const { data, isLoading } = useQuery({
    queryKey: ['listings', view, search, page],
    queryFn: async () => {
      const res = await vDotnetApi.getListings({
        view, keyword: search || undefined,
        from: page * PAGE, to: (page + 1) * PAGE,
      }) as { items: Listing[]; total: number; from: number };
      return res;
    },
    staleTime: 30_000,
  });

  const listings = data?.items ?? [];
  const total    = data?.total ?? 0;
  const pages    = Math.max(1, Math.ceil(total / PAGE));

  const TH: React.CSSProperties = {
    textAlign: 'left', padding: '10px 14px', fontSize: 11, fontWeight: 600,
    color: TXTSUB, textTransform: 'uppercase', letterSpacing: .5,
    background: '#eef1f6', position: 'sticky', top: 0, zIndex: 10,
    boxShadow: 'inset 0 -1px 0 #d5d9e2',
  };
  const TD: React.CSSProperties = {
    padding: '11px 14px', fontSize: 13, color: TXT, boxShadow: 'inset 0 -1px 0 #e5e7eb',
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', overflow: 'hidden' }}>

      {/* View tabs + search */}
      <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        {/* Tabs */}
        <div style={{ display: 'flex', gap: 2, flexShrink: 0, background: '#e2e6f0', borderRadius: 7, padding: 3 }}>
          {VIEWS.map(v => (
            <button key={v.key}
              onClick={() => { setView(v.key); setPage(0); }}
              style={{
                whiteSpace: 'nowrap', fontSize: 12, fontWeight: 500, padding: '4px 10px',
                border: 'none', borderRadius: 5, cursor: 'pointer',
                background: view === v.key ? '#fff' : 'transparent',
                color: view === v.key ? TXTNAME : TXTSUB,
                boxShadow: view === v.key ? '0 1px 3px rgba(0,0,0,.1)' : 'none',
                fontFamily: 'inherit',
              }}>
              {v.label}
            </button>
          ))}
        </div>
        {/* Search */}
        <div className="sb" style={{ height: 30, maxWidth: 220, flex: 1 }}>
          <input placeholder="Search address, MLS…" value={search} style={{ fontSize: 12 }}
            onChange={e => { setSearch(e.target.value); setPage(0); }} />
        </div>
        <span style={{ fontSize: 12, color: TXTSUB, whiteSpace: 'nowrap', flexShrink: 0 }}>
          {total.toLocaleString()} listing{total !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        {isLoading
          ? <div style={{ padding: 40, textAlign: 'center', color: TXTSUB }}>Loading…</div>
          : listings.length === 0
            ? <div style={{ padding: 40, textAlign: 'center', color: TXTSUB }}>No listings found.</div>
            : (
              <table style={{ width: '100%', minWidth: 680, borderCollapse: 'collapse' }}>
                <colgroup>
                  <col style={{ width: 56 }} />
                  <col />
                  <col style={{ width: 110 }} />
                  <col style={{ width: 56 }} />
                  <col style={{ width: 56 }} />
                  <col style={{ width: 120 }} />
                  <col style={{ width: 110 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th style={TH} />
                    <th style={TH}>Address</th>
                    <th style={TH}>Price</th>
                    <th style={TH}>Beds</th>
                    <th style={TH}>Baths</th>
                    <th style={TH}>Type</th>
                    <th style={TH}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {listings.map((l, i) => {
                    const thumb = l.media?.thumbnail ?? l.media?.photos?.[0]?.url;
                    return (
                      <tr key={l.id}
                        style={{ background: i % 2 ? '#f9fafb' : '#fff', cursor: 'pointer' }}
                        onClick={() => navigate(`/listings/${l.id}`)}>
                        <td style={{ ...TD, padding: '6px 8px' }}>
                          {thumb
                            ? <img src={thumb} alt="" style={{ width: 48, height: 36, objectFit: 'cover', borderRadius: 4 }} />
                            : <div style={{ width: 48, height: 36, background: '#e5e7eb', borderRadius: 4 }} />}
                        </td>
                        <td style={{ ...TD, color: TXTNAME, fontWeight: 500 }}>{fmtAddr(l.address)}</td>
                        <td style={TD}>{fmtPrice(l.price?.value)}</td>
                        <td style={TD}>{l.features?.bedrooms ?? '—'}</td>
                        <td style={TD}>{l.features?.bathsCombined ?? l.features?.bathsFull ?? '—'}</td>
                        <td style={{ ...TD, fontSize: 12 }}>{l.propertyType ?? l.features?.propertyType ?? '—'}</td>
                        <td style={{ ...TD, fontSize: 12 }}>{l.meta?.marketStatus ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
      </div>

      {/* Pagination */}
      {pages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 6, padding: '12px 0', borderTop: '1px solid #e5e7eb', flexShrink: 0 }}>
          <button className="pbtn" onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}>Prev</button>
          {Array.from({ length: Math.min(7, pages) }, (_, i) => i + Math.max(0, page - 3)).map(p => (
            <button key={p} className={'pbtn' + (p === page ? ' on' : '')} onClick={() => setPage(p)}>{p + 1}</button>
          ))}
          <button className="pbtn" onClick={() => setPage(p => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}>Next</button>
        </div>
      )}
    </div>
  );
}
