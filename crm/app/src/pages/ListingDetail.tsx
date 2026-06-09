// SCAFFOLD — functional base for the Listing Detail page.
// Read-only. Design polish by Mike / Alex.
// Backend: GET /api/listings/:id via vDotnetApi.

import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { vDotnetApi } from '../api/client';
import { TXT, TXTSUB, TXTNAME } from '../lib/constants';

const fmtPrice = (v?: number) =>
  v ? '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—';

export default function ListingDetail() {
  const { id }   = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [photo, setPhoto] = useState(0);

  const { data: listing, isLoading, isError } = useQuery({
    enabled: !!id,
    queryKey: ['listing', id],
    queryFn: () => vDotnetApi.getListing(id!) as Promise<Record<string, unknown>>,
    staleTime: 60_000,
  });

  if (isLoading) return <div style={{ padding: 40, color: TXTSUB }}>Loading listing…</div>;
  if (isError || !listing)
    return (
      <div style={{ padding: 40 }}>
        <div style={{ color: 'var(--danger)', marginBottom: 12 }}>Listing not found.</div>
        <button className="vbtn" onClick={() => navigate('/listings')}>← Back to Listings</button>
      </div>
    );

  const addr     = listing.address as Record<string, string> | undefined;
  const price    = listing.price   as { value?: number }     | undefined;
  const feat     = listing.features as Record<string, unknown> | undefined;
  // Media.Photos is List<string> in the .NET model — plain URL strings, not objects
  const media    = listing.media    as { thumbnail?: string; photos?: string[]; virtualTour?: string } | undefined;
  const meta     = listing.meta     as Record<string, unknown> | undefined;
  const rawPhotos: string[] = media?.photos?.length
    ? media.photos
    : media?.thumbnail ? [media.thumbnail] : [];

  const CARD: React.CSSProperties = {
    background: '#fff', border: '1px solid #d5d9e2', borderRadius: 10,
    padding: 20, marginBottom: 16,
  };
  const LBL: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: TXTSUB, textTransform: 'uppercase', letterSpacing: .5, marginBottom: 4 };
  const VAL: React.CSSProperties = { fontSize: 14, color: TXT };

  const field = (label: string, value: unknown) => (
    <div style={{ marginBottom: 14 }}>
      <div style={LBL}>{label}</div>
      <div style={VAL}>{value != null && value !== '' ? String(value) : '—'}</div>
    </div>
  );

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '24px' }}>

      {/* Back */}
      <button className="vbtn" style={{ marginBottom: 20 }} onClick={() => navigate('/listings')}>
        ← Listings
      </button>

      {/* Hero — photos */}
      {rawPhotos.length > 0 && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 24, alignItems: 'flex-start' }}>
          <img
            src={rawPhotos[photo]}
            alt=""
            style={{ flex: 1, height: 340, objectFit: 'cover', borderRadius: 10, minWidth: 0 }}
          />
          {rawPhotos.length > 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 100, maxHeight: 340, overflowY: 'auto' }}>
              {rawPhotos.slice(0, 12).map((url, i) => (
                <img key={i} src={url} alt=""
                  onClick={() => setPhoto(i)}
                  style={{
                    width: 100, height: 66, objectFit: 'cover', borderRadius: 6,
                    cursor: 'pointer', border: i === photo ? '2px solid var(--primary)' : '2px solid transparent',
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Header — address + price */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 22, fontWeight: 700, color: TXTNAME, marginBottom: 4 }}>
          {[addr?.street, addr?.city, addr?.stateAbbr, addr?.zip].filter(Boolean).join(', ') || id}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontSize: 24, fontWeight: 800, color: 'var(--primary)' }}>{fmtPrice(price?.value)}</span>
          {meta?.marketStatus != null && (
            <span style={{ padding: '3px 10px', borderRadius: 12, background: '#f1f5f9', fontSize: 12, fontWeight: 600, color: TXTSUB }}>
              {String(meta.marketStatus)}
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

        {/* Key facts */}
        <div style={CARD}>
          <div style={{ ...LBL, marginBottom: 16 }}>Property Details</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 24px' }}>
            {field('Bedrooms',     feat?.bedrooms)}
            {field('Baths',        (feat?.bathsCombined as number) ?? (feat?.bathsFull as number))}
            {field('Property Type', listing.propertyType ?? feat?.propertyType)}
            {field('MLS #',        meta?.mlsId)}
            {field('Country',      addr?.country)}
            {field('State',        addr?.state)}
          </div>
          {media?.virtualTour && (
            <a href={media.virtualTour} target="_blank" rel="noreferrer"
              style={{ display: 'inline-block', marginTop: 8, fontSize: 13, color: 'var(--primary)' }}>
              Virtual Tour →
            </a>
          )}
        </div>

        {/* Description */}
        <div style={CARD}>
          <div style={{ ...LBL, marginBottom: 12 }}>Description</div>
          <div style={{ fontSize: 13, color: TXT, lineHeight: 1.6, maxHeight: 240, overflow: 'auto' }}>
            {listing.description
              ? String(listing.description)
              : <span style={{ color: TXTSUB }}>No description available.</span>}
          </div>
        </div>

      </div>

      {/* Listing ID */}
      <div style={{ marginTop: 8, fontSize: 11, color: '#cbd5e1' }}>ID: {id}</div>
    </div>
  );
}
