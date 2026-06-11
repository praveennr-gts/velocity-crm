"use client";
// ListingPickerModal — exact port of crm/js/social-marketing.jsx
// lines 5765-5834 (76 lines in the original).
//
// First step of "Create New Post". Click → opens this picker; pick
// a listing → opens SocialPostGenerator with that listing pre-loaded.
//
// What's preserved verbatim:
//  • Dark #0f172a modal, 980px max width, 14px border radius
//  • Purple var(--primary) header with Building icon + "PICK A LISTING"
//    uppercase title + X close
//  • Auto-fill grid (minmax 280px) with 18px gap, padding 18
//  • Listing cards: 300px tall, dark #1c2740, #2d3a55 border,
//    hover lifts + glows purple
//  • Photo background with strong bottom gradient
//  • Gold price pill top-right (#f4bd58 .97)
//  • Address + city + BD/BA/SF chips overlay at bottom
//  • Sort by price descending — luxury first

import { useEffect, useState, useMemo } from 'react';
import { Ic } from '../Ic';

export interface PickerListing {
  id: string;
  addr: string;
  city?: string;
  state?: string;
  price?: number;
  beds?: number;
  baths?: number;
  sqft?: number;
  type?: string;
  status?: string;
  description?: string;   // legacy SocialPostGenerator seeds narrationScript from this
  photos?: string[];
  // Allow any other fields to pass through to SocialPostGenerator
  // without dropping data the composer might use.
  [key: string]: unknown;
}

export interface ListingPickerModalProps {
  listings: PickerListing[];
  onPick: (listing: PickerListing) => void;
  onClose: () => void;
}

function fmtMoneyShort(price: number | undefined): string {
  if (!price || price <= 0) return '—';
  if (price >= 1_000_000) {
    const m = price / 1_000_000;
    return '$' + (m >= 10 ? m.toFixed(1) : m.toFixed(2)).replace(/\.?0+$/, '') + 'M';
  }
  if (price >= 1_000) return '$' + Math.round(price / 1000) + 'K';
  return '$' + price.toLocaleString();
}

export default function ListingPickerModal({ listings, onPick, onClose }: ListingPickerModalProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  // Sort by price descending — luxury listings first (matches original).
  const sortedListings = useMemo(
    () => [...(listings || [])].sort((a, b) => (b.price || 0) - (a.price || 0)),
    [listings],
  );

  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)',
      display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
      zIndex: 1500, padding: '60px 24px 24px',
      opacity: mounted ? 1 : 0, transition: 'opacity .3s ease-out',
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: '#0f172a', borderRadius: 14,
        width: '100%', maxWidth: 980, maxHeight: 'calc(100vh - 96px)',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 30px 80px rgba(0,0,0,.45)', overflow: 'hidden',
        transform: mounted ? 'scale(1) translateY(0)' : 'scale(.96) translateY(-12px)',
        transition: 'transform .4s cubic-bezier(.2,.9,.3,1.05)',
      }}>
        {/* Header */}
        <div style={{
          background: 'var(--primary)', padding: '14px 20px',
          display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
        }}>
          <Ic name="Building" size={18} style={{ color: '#fff' }} />
          <span style={{
            fontSize: 12, fontWeight: 700, color: '#fff',
            letterSpacing: '.4px', textTransform: 'uppercase',
          }}>Pick a listing</span>
          <div style={{
            marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)',
            display: 'flex', borderRadius: 4, padding: 4,
          }} onClick={onClose}>
            <Ic name="X" size={16} />
          </div>
        </div>

        {/* Grid */}
        <div style={{
          flex: 1, minHeight: 0, overflow: 'auto', padding: 18,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: 18,
        }}>
          {sortedListings.slice(0, 30).map((L) => (
            <div key={L.id} onClick={() => onPick(L)} style={{
              display: 'block', background: '#1c2740',
              border: '1px solid #2d3a55', borderRadius: 10,
              overflow: 'hidden', cursor: 'pointer',
              transition: 'transform .15s, border-color .15s, box-shadow .15s',
              alignSelf: 'start', minHeight: 300,
            }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.boxShadow = '0 10px 24px rgba(0,0,0,.35)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.borderColor = '#2d3a55'; e.currentTarget.style.boxShadow = ''; }}>
              <div style={{ position: 'relative', height: 300, minHeight: 300, overflow: 'hidden', display: 'block' }}>
                {/* Photo */}
                <div style={{
                  position: 'absolute', inset: 0,
                  backgroundImage: `url("${(L.photos || [])[0] || ''}")`,
                  backgroundSize: 'cover', backgroundPosition: 'center',
                  backgroundColor: '#0f172a',
                }} />
                {/* Strong bottom gradient — guarantees address legibility */}
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'linear-gradient(to top, rgba(0,0,0,.92) 0%, rgba(0,0,0,.7) 25%, rgba(0,0,0,.0) 55%)',
                  pointerEvents: 'none',
                }} />
                {/* Gold price pill TR */}
                <div style={{
                  position: 'absolute', top: 12, right: 12,
                  padding: '6px 12px',
                  background: 'rgba(var(--brand-gold-rgb),.97)',
                  color: '#1a2029', borderRadius: 14,
                  fontSize: 12, fontWeight: 800, letterSpacing: '.2px',
                  boxShadow: '0 4px 10px rgba(0,0,0,.4)',
                }}>{fmtMoneyShort(L.price)}</div>
                {/* Address block BL */}
                <div style={{ position: 'absolute', left: 16, right: 16, bottom: 14, color: '#fff' }}>
                  <div style={{
                    fontSize: 15, fontWeight: 700, lineHeight: 1.25,
                    letterSpacing: '-0.01em',
                    textShadow: '0 2px 6px rgba(0,0,0,.7)',
                    wordBreak: 'break-word',
                  }}>{L.addr}</div>
                  <div style={{
                    fontSize: 11.5, color: 'rgba(255,255,255,.85)',
                    marginTop: 3, marginBottom: 9,
                    textShadow: '0 1px 4px rgba(0,0,0,.6)',
                  }}>{L.city}</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {L.beds && L.beds > 0 && (
                      <div style={{ padding: '3px 8px', background: 'rgba(0,0,0,.65)', borderRadius: 4, fontSize: 10, fontWeight: 700, color: '#fff', letterSpacing: '.3px' }}>{L.beds} BD</div>
                    )}
                    {L.baths && L.baths > 0 && (
                      <div style={{ padding: '3px 8px', background: 'rgba(0,0,0,.65)', borderRadius: 4, fontSize: 10, fontWeight: 700, color: '#fff', letterSpacing: '.3px' }}>{L.baths} BA</div>
                    )}
                    {L.sqft && L.sqft > 0 && (
                      <div style={{ padding: '3px 8px', background: 'rgba(0,0,0,.65)', borderRadius: 4, fontSize: 10, fontWeight: 700, color: '#fff', letterSpacing: '.3px' }}>{L.sqft.toLocaleString()} SF</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
          {sortedListings.length === 0 && (
            <div style={{
              gridColumn: '1 / -1', padding: 40, textAlign: 'center',
              color: '#94a3b8', fontSize: 13,
            }}>
              No listings available. Configure LISTINGS_DATABASE_URL on the API to enable the picker.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
