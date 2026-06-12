"use client";
// ListingsTab + PortfolioTab — TypeScript port of crm/js/listings.jsx
// Preserves all features: filters, list/map toggle, Leaflet map,
// saved searches (Portfolio API), PflioCell, tour pane, bulk actions,
// listing detail overlay, pagination, multi-select.

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Ic, ActIc } from '@/components/crm/Ic';
import QuickActions from '@/components/crm/QuickActions';
import ActivityModal from '@/components/crm/modals/ActivityModal';
import EmailComposer from '@/components/crm/modals/EmailComposer';
import { QUICK_ACTS } from '@/lib/crm/listings-constants';
import { TXT, TXTSUB, TXTNAME, DD_WRAP_OPEN } from '@/lib/crm/constants';
import {
  vPortfolioApi,
  type PortfolioUser,
  type SavedEntry,
} from '@/lib/crm/client';
import {
  LISTING_DATA, LD_PP, LISTING_IMGS, LISTING_IMGS_LG,
  PFLIO_CFG, PFLIO_OPTIONS, LST_STAT_CLR, LAIC_TO_TYPE,
  type Listing,
} from '@/lib/crm/listingData';
import { vDotnetApi } from '@/lib/crm/client';

// ── MyListing → Listing mapper ────────────────────────────────────────────
// Converts the unified /api/listings response shape to the internal Listing
// type used throughout the tab. All rendering stays unchanged.
function myListingToListing(m: Record<string, unknown>): Listing {
  const parsePx = (s: unknown) => {
    if (typeof s === 'number') return s;
    return parseFloat(String(s ?? '0').replace(/[^0-9.]/g, '')) || 0;
  };
  const photos = (m.photos as Array<{ key: number; value: string }> | null) ?? [];
  return {
    id:          String(m.idListing ?? ''),
    addr:        String(m.address ?? m.addrDisplay ?? ''),
    city:        [m.addrCity, m.addrStateAbbr].filter(Boolean).join(', '),
    price:       parsePx(m.priceUnformatted),
    beds:        parsePx(m.bedroom),
    baths:       parsePx(m.bathsCombined ?? m.bathsFull),
    sqft:        parsePx(m.sqFeetInteriorDisplay),
    type:        String(m.decodePropertyType ?? ''),
    status:      String(m.decodeMarketStatus ?? ''),
    pflio:       '',
    laIc:        '',
    laDt:        String(m.dateAdded ?? m.dateNewSource ?? ''),
    laAct:       '',
    thumbUrl:    (m.propertyThumbnail as string | null) ?? photos[0]?.value,
    photos,
    virtualTour: m.virtualTour as string | undefined,
    description: m.commentsLong as string | undefined,
    idMLS:       m.idMLS as string | undefined,
  };
}

// ── useListingsApi ────────────────────────────────────────────────────────
// Fetches listings from the unified /api/listings endpoint and maps them
// to the Listing[] shape. Falls back to LISTING_DATA on error so the tab
// stays functional if the backend is unavailable.
function useListingsApi(view = 'mine') {
  const [listings, setListings] = useState<Listing[]>(LISTING_DATA);
  const [total, setTotal] = useState(LISTING_DATA.length);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await vDotnetApi.getListings({ view, from: 0, to: 500 }) as {
          status?: boolean;
          data?: { totalListingCount: number; listings: Record<string, unknown>[] };
        };
        if (cancelled) return;
        if (res?.data?.listings?.length) {
          setListings(res.data.listings.map(myListingToListing));
          setTotal(res.data.totalListingCount);
        }
      } catch {
        // Keep LISTING_DATA as fallback — tab remains functional offline
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [view]);

  return { listings, total, loading };
}
import { type RangeVal, PRICE_RANGE_MAX, SQFT_RANGE_MAX } from './ListingsToolbar';
import { SuggestListingsPane, EmailMarketingPane, PrintMarketingPane, TourPane } from './ListingMarketingPanes';
import { ListingChatPanel, ChatBubble, useListingUnreadSet } from './ListingChatPanel';
import type { ActivityRow } from '@/components/crm/dashboard/ScheduleSection';
import type { ContactRow } from '@/components/crm/dashboard/ScheduleSection';

type QuickActionKey = 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task';

// ── Fix Leaflet default icon paths broken by bundlers ──────────────────
import leafletIconUrl from 'leaflet/dist/images/marker-icon.png';
import leafletIconUrl2x from 'leaflet/dist/images/marker-icon-2x.png';
import leafletShadowUrl from 'leaflet/dist/images/marker-shadow.png';
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: leafletIconUrl,
  iconRetinaUrl: leafletIconUrl2x,
  shadowUrl: leafletShadowUrl,
});

// ── API status translation (frontend "Uninterested" ↔ API "Not Interested") ──
function toApiStatus(s: string) { return s === 'Uninterested' ? 'Not Interested' : s; }
function fromApiStatus(s: string) { return s === 'Not Interested' ? 'Uninterested' : s; }

// ── useContactPortfolioAccount ────────────────────────────────────────────
// Resolves a CRM contact to its Portfolio user in a SINGLE call by contact id
// (affinity schema) — replaces the old list-accounts + per-account member
// email-scan (1+N) loop. A 404 means the contact has no portfolio user, which
// degrades gracefully (account stays null, no error banner) — matching the old
// "no account resolved" behavior; only real failures surface as `error`.
// The returned object keeps the `account` field name (now a PortfolioUser) so
// downstream consumers read `account.idUser` for every subsequent call.
export function useContactPortfolioAccount(contact: ContactRow | null) {
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState<string | null>(null);
  const [account, setAccount] = useState<PortfolioUser | null>(null);
  const [bumpN, setBumpN] = useState(0);
  const refresh = () => setBumpN((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null); setAccount(null);
      try {
        const cid = (contact?.id || '').trim();
        if (!cid) { setLoading(false); return; }
        const user = await vPortfolioApi.getPortfolioUserByContact(cid) as PortfolioUser | null;
        if (!cancelled) setAccount(user || null);
      } catch (e) {
        // 404 = contact has no portfolio user → not an error, just no account.
        const msg = (e as Error)?.message || String(e);
        if (!cancelled) { if (/\b404\b/.test(msg)) setAccount(null); else setError(msg); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [contact?.id, bumpN]);

  return { loading, error, account, refresh };
}

// ── useContactSavedListings ───────────────────────────────────────────────
export function useContactSavedListings(contact: ContactRow | null) {
  const acct = useContactPortfolioAccount(contact);
  const [savedListings, setSavedListings] = useState<SavedEntry[]>([]);
  const [bumpN, setBumpN] = useState(0);
  const reloadListings = () => setBumpN((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    if (!acct.account) { setSavedListings([]); return; }
    (async () => {
      try {
        const r = await vPortfolioApi.listSavedListings(acct.account!.idUser) as { data?: SavedEntry[] };
        if (!cancelled) setSavedListings(r.data || []);
      } catch (e) {
        if (!cancelled) console.warn('[useContactSavedListings]', (e as Error)?.message);
      }
    })();
    return () => { cancelled = true; };
  }, [acct.account?.idUser, bumpN]);

  const byListingId = useMemo(() => {
    const m: Record<string, SavedEntry> = {};
    for (const r of savedListings) m[r.callString] = r;
    return m;
  }, [savedListings]);

  const refresh = () => { acct.refresh(); reloadListings(); };
  return {
    loading: acct.loading, error: acct.error,
    account: acct.account, savedListings, byListingId, refresh, reloadListings,
  };
}

// ── persistPflioChange ────────────────────────────────────────────────────
async function persistPflioChange({
  listing, uiStatus, apiByListingId, portfolioAccount,
  setPflioMap, reloadListings, where,
}: {
  listing: Listing; uiStatus: string;
  apiByListingId: Record<string, SavedEntry>;
  portfolioAccount: PortfolioUser | null;
  setPflioMap: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  reloadListings: () => void;
  where: string;
}) {
  const apiRow = apiByListingId[listing.id];
  setPflioMap((p) => ({ ...p, [listing.id]: uiStatus }));
  try {
    if (apiRow && uiStatus) {
      await vPortfolioApi.setListingStatus(apiRow.id, toApiStatus(uiStatus));
    } else if (!apiRow && uiStatus && portfolioAccount) {
      await vPortfolioApi.post('/saved-entries', {
        idUser: portfolioAccount.idUser,
        entryType: 'Listing',
        callString: listing.id,
        status: toApiStatus(uiStatus),
      });
    } else if (!portfolioAccount) {
      console.warn(`[${where}] no Portfolio account — change is local-only`);
      return;
    }
    setPflioMap((p) => { const n = { ...p }; delete n[listing.id]; return n; });
    reloadListings();
  } catch (e) {
    console.warn(`[${where}] persistPflioChange failed:`, (e as Error)?.message);
    alert('Couldn\'t save status: ' + ((e as Error)?.message || e));
    reloadListings();
  }
}

// ── PflioCell ─────────────────────────────────────────────────────────────
// Verbatim port of crm/js/listings.jsx PflioCell — uses the .st-cell/.arr
// classes so the chevron only shows on hover/open, and an empty status renders
// just the blank checkbox + spacer (no "—"), matching legacy.
function PflioCell({ value, onUpdate }: { value: string; onUpdate: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [flip, setFlip] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const isEmpty = !value;
  const allOpts = [...PFLIO_OPTIONS, 'None'];
  const SW = 130;
  const doOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!open && ref.current) { const rect = ref.current.getBoundingClientRect(); setFlip(rect.bottom + 220 > window.innerHeight); }
    setOpen(!open);
  };
  return (
    <div ref={ref} style={{ position: 'relative', width: SW, ...(open ? DD_WRAP_OPEN : {}) }}>
      <div className={'st-cell' + (open ? (flip ? ' st-open-up' : ' st-open') : '')} onClick={doOpen}>
        {isEmpty
          ? <div style={{ width: 12, height: 12, border: '1.5px solid #d1d5db', borderRadius: 3, background: '#fff', flexShrink: 0 }} />
          : <div style={{ width: 12, height: 12, borderRadius: 3, background: (PFLIO_CFG[value] || { c: '#94a3b8' }).c, flexShrink: 0 }} />}
        {!isEmpty && <span style={{ fontSize: 12, color: TXT, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</span>}
        {isEmpty && <span style={{ flex: 1 }} />}
        <span className="arr" style={{ color: '#94a3b8' }}><Ic name="ChevronDown" size={12} /></span>
      </div>
      {open && (
        <div style={{ position: 'absolute', left: 0, right: 0, background: '#fff', border: '1px solid #d4d4e8', zIndex: 50, ...(flip ? { bottom: '100%', borderBottom: 'none', borderRadius: '6px 6px 0 0' } : { top: '100%', borderTop: 'none', borderRadius: '0 0 6px 6px' }) }} onClick={(e) => e.stopPropagation()}>
          {allOpts.filter((s) => (s === 'None' ? !isEmpty : value !== s)).map((s, idx, arr) => {
            const isNone = s === 'None';
            const c = isNone ? null : (PFLIO_CFG[s] || { c: '#94a3b8' }).c;
            return (
              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', cursor: 'pointer', fontSize: 12, color: TXT, transition: 'background .15s', whiteSpace: 'nowrap', borderBottom: idx < arr.length - 1 ? '1px solid #e8eaef' : 'none' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
                onClick={() => { onUpdate(isNone ? '' : s); setOpen(false); }}>
                {isNone
                  ? <div style={{ width: 12, height: 12, border: '1.5px solid #d1d5db', borderRadius: 3, background: '#fff', flexShrink: 0 }} />
                  : <div style={{ width: 12, height: 12, borderRadius: 3, background: c as string, flexShrink: 0 }} />}
                <span>{s}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── ListingThumbHover ─────────────────────────────────────────────────────
// Verbatim port of crm/js/listings.jsx:57 — hovering the thumbnail opens a
// dark 300×223 preview anchored to the right of the cell (flips left near the
// viewport edge, clamps top/bottom), with a prev/next image carousel, a top
// BD/BR · SF · price bar, and a bottom address bar. Hover-intent (120ms close
// delay) lets the cursor travel from the thumb into the popup without closing.
function ListingThumbHover({ listing, imgIndex, thumbStyle }: {
  listing: Listing; imgIndex: number; thumbStyle?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const [ci, setCi] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const N = LISTING_IMGS_LG.length;
  const W = 300, H = 223;
  const cancelClose = () => { if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; } };
  const scheduleClose = () => { cancelClose(); closeTimer.current = setTimeout(() => { setOpen(false); setCi(0); }, 120); };
  const openNow = () => {
    cancelClose();
    const r = thumbRef.current && thumbRef.current.getBoundingClientRect();
    if (!r) return;
    let left = r.right + 10, top = r.top + r.height / 2 - H / 2;
    if (left + W > window.innerWidth - 12) left = r.left - W - 10;
    if (top < 12) top = 12;
    if (top + H > window.innerHeight - 12) top = window.innerHeight - H - 12;
    setPos({ left, top }); setOpen(true);
  };
  useEffect(() => () => cancelClose(), []);
  const thumbSrc = listing.thumbUrl ?? LISTING_IMGS[imgIndex % LISTING_IMGS.length];
  const baseThumb: React.CSSProperties = thumbStyle || { width: 48, height: 34, borderRadius: 4 };
  return (
    <div ref={thumbRef} onMouseEnter={openNow} onMouseLeave={scheduleClose}
      style={{ ...baseThumb, overflow: 'hidden', background: '#e2e8f0', flexShrink: 0, position: 'relative', cursor: 'pointer' }}>
      <img src={thumbSrc} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      {open && pos && (
        <div onMouseEnter={cancelClose} onMouseLeave={scheduleClose}
          style={{ position: 'fixed', left: pos.left, top: pos.top, width: W, height: H, background: '#0d1628', borderRadius: 6, overflow: 'hidden', boxShadow: '0 18px 40px rgba(0,0,0,.4)', zIndex: 1000 }}>
          <img src={listing.photos?.[ci]?.value ?? LISTING_IMGS_LG[(imgIndex + ci) % N]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 22, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 10px', color: '#fff', fontSize: 9, fontWeight: 700, letterSpacing: '.03em' }}>
            <span>{listing.beds}BD/{listing.baths}BR</span>
            <span>{listing.sqft.toLocaleString()} SF</span>
            <span>{'$' + listing.price.toLocaleString()}</span>
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 30, background: 'rgba(0,0,0,0.55)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 10px' }}>
            <span style={{ fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{listing.addr}</span>
          </div>
          <button type="button" onClick={(e) => { e.stopPropagation(); setCi((c) => (c - 1 + N) % N); }} aria-label="Previous" style={{ position: 'absolute', left: 6, top: '50%', transform: 'translateY(-50%)', width: 26, height: 26, borderRadius: '50%', background: 'rgba(0,0,0,.45)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,.18)' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); setCi((c) => (c + 1) % N); }} aria-label="Next" style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 26, height: 26, borderRadius: '50%', background: 'rgba(0,0,0,.45)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,.18)' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
          </button>
        </div>
      )}
    </div>
  );
}

// ── LstFilter ─────────────────────────────────────────────────────────────
// Dropdown filter chip used in the filter toolbar.
type FilterVariant = 'select' | 'multiSelect';
function LstFilter({
  label, value, options, onChange, variant = 'select',
}: {
  label: string;
  value: string | string[];
  options: string[];
  onChange: (v: string | string[]) => void;
  variant?: FilterVariant;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const hasValue = variant === 'multiSelect' ? (value as string[]).length > 0 : !!value;
  const displayText = variant === 'multiSelect'
    ? (value as string[]).length ? (value as string[]).join(', ') : ''
    : (value as string);
  const toggleMulti = (x: string) => {
    const cur = value as string[];
    onChange(cur.includes(x) ? cur.filter((v) => v !== x) : [...cur, x]);
  };
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <div
        style={{
          display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px',
          border: '1px solid ' + (hasValue ? '#a5b4fc' : '#d5d9e2'), borderRadius: 6,
          background: hasValue ? '#eef0ff' : '#fff', cursor: 'pointer', fontSize: 12,
          color: hasValue ? 'var(--primary)' : '#94a3b8', fontWeight: hasValue ? 600 : 400,
          whiteSpace: 'nowrap', userSelect: 'none',
        }}
        onClick={() => setOpen(!open)}>
        {displayText || label}
        {hasValue && (
          <span style={{ display: 'flex', cursor: 'pointer' }}
            onClick={(e) => { e.stopPropagation(); onChange(variant === 'multiSelect' ? [] : ''); }}>
            <Ic name="X" size={11} />
          </span>
        )}
        <Ic name="ChevronDown" size={12} style={{ color: '#94a3b8' }} />
      </div>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, zIndex: 200, marginTop: 4,
          background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8,
          boxShadow: '0 8px 24px rgba(0,0,0,.12)', minWidth: 140, overflow: 'hidden',
        }}>
          {options.map((o) => {
            const active = variant === 'multiSelect' ? (value as string[]).includes(o) : false;
            return (
              <div key={o}
                style={{ padding: '9px 12px', fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
                onClick={() => {
                  if (variant === 'multiSelect') { toggleMulti(o); }
                  else { onChange(o); setOpen(false); }
                }}>
                {variant === 'multiSelect' && (
                  <div style={{ width: 13, height: 13, border: '1px solid ' + (active ? 'var(--primary)' : '#d1d5db'), borderRadius: 3, background: active ? 'var(--primary)' : '#fff', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {active && <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"><polyline points="20 6 9 17 4 12" /></svg>}
                  </div>
                )}
                <span style={{ color: active ? 'var(--primary)' : TXT, fontWeight: active ? 600 : 400 }}>{o}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── PortfolioFilter ───────────────────────────────────────────────────────
function PortfolioFilter({ value, counts, onChange }: {
  value: string; counts: Record<string, number>; onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const total = PFLIO_OPTIONS.reduce((s, k) => s + (counts[k] || 0), 0);
  const label = value || 'All Listings';
  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <div onClick={() => setOpen(!open)}
        style={{ display: 'flex', alignItems: 'center', gap: 8, height: 32, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', cursor: 'pointer', width: 180, fontSize: 12, color: '#334155' }}>
        {value ? <div style={{ width: 12, height: 12, borderRadius: 3, background: (PFLIO_CFG[value] || { c: '#94a3b8' }).c, flexShrink: 0 }} /> : null}
        <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: value ? '#334155' : '#94a3b8' }}>{label} ({value ? (counts[value] || 0) : total})</span>
        {value && <span className="fclear" onClick={(e) => { e.stopPropagation(); onChange(''); }} style={{ display: 'flex', alignItems: 'center', color: '#94a3b8', cursor: 'pointer' }}><Ic name="X" size={14} /></span>}
        <span style={{ color: '#94a3b8', display: 'flex', transform: open ? 'rotate(180deg)' : '', transition: 'transform .15s' }}><Ic name="ChevronDown" size={14} /></span>
      </div>
      {open && (
        <div style={{ position: 'absolute', top: 'calc(100% + 4px)', right: 0, minWidth: 220, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 6, boxShadow: '0 8px 24px rgba(15,23,32,.14)', zIndex: 200, overflow: 'hidden' }}>
          <div onClick={() => { onChange(''); setOpen(false); }}
            style={{ padding: '11px 14px', fontSize: 13, color: '#334155', cursor: 'pointer', borderBottom: '1px solid #e8eaef', background: !value ? '#f4f6ff' : '#fff', display: 'flex', alignItems: 'center', gap: 10 }}
            onMouseEnter={(e) => { if (value) e.currentTarget.style.background = '#f9fafb'; }}
            onMouseLeave={(e) => { if (value) e.currentTarget.style.background = '#fff'; }}>
            <span style={{ flex: 1 }}>All Listings</span>
            <span style={{ color: '#94a3b8', fontSize: 12 }}>({total})</span>
          </div>
          {PFLIO_OPTIONS.map((k, i) => (
            <div key={k} onClick={() => { onChange(k); setOpen(false); }}
              style={{ padding: '11px 14px', fontSize: 13, color: '#334155', cursor: 'pointer', borderBottom: i < PFLIO_OPTIONS.length - 1 ? '1px solid #e8eaef' : 'none', background: value === k ? '#f4f6ff' : '#fff', display: 'flex', alignItems: 'center', gap: 10 }}
              onMouseEnter={(e) => { if (value !== k) e.currentTarget.style.background = '#f9fafb'; }}
              onMouseLeave={(e) => { if (value !== k) e.currentTarget.style.background = '#fff'; }}>
              <div style={{ width: 12, height: 12, borderRadius: 3, background: (PFLIO_CFG[k] || { c: '#94a3b8' }).c, flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{k}</span>
              <span style={{ color: '#94a3b8', fontSize: 12 }}>({counts[k] || 0})</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── SavedSearchSelect ─────────────────────────────────────────────────────
function SavedSearchSelect({ value, onChange, searches, onApply, onDelete }: {
  value: string; onChange: (v: string) => void;
  searches: SavedEntry[]; onApply: (s: SavedEntry) => void;
  onDelete: (s: SavedEntry) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 6, height: 30, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', cursor: 'pointer', fontSize: 12, color: value ? 'var(--primary)' : TXTSUB, userSelect: 'none' }}
        onClick={() => setOpen(!open)}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill={value ? 'var(--primary)' : 'none'} stroke={value ? 'var(--primary)' : '#94a3b8'} strokeWidth="2" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
        {value || 'Saved Searches'}
        <Ic name="ChevronDown" size={11} style={{ color: '#94a3b8' }} />
      </div>
      {open && (
        <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 200, marginTop: 4, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.12)', minWidth: 240, overflow: 'hidden' }}>
          {searches.length === 0 ? (
            <div style={{ padding: '12px 14px', fontSize: 12, color: TXTSUB }}>No saved searches</div>
          ) : searches.map((s) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ flex: 1, fontSize: 12, color: TXT, cursor: 'pointer', fontWeight: value === s.callString ? 600 : 400 }}
                onClick={() => { onChange(s.callString); onApply(s); setOpen(false); }}>
                {s.callString}
              </span>
              <span style={{ fontSize: 11, color: 'var(--primary)', cursor: 'pointer' }}
                onClick={(e) => { e.stopPropagation(); onApply(s); setOpen(false); }}>Apply</span>
              <span style={{ fontSize: 11, color: TXTSUB, cursor: 'pointer' }}
                onClick={(e) => { e.stopPropagation(); onDelete(s); }}>×</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── LiveSavedSearchesPanel ────────────────────────────────────────────────
function LiveSavedSearchesPanel({
  contact, priceF, bedsF, bathsF, sqftF, typeF,
  setPriceF, setBedsF, setBathsF, setSqftF, setTypeF, refreshKey,
}: {
  contact: ContactRow;
  priceF: string; bedsF: string; bathsF: string; sqftF: string; typeF: string[];
  setPriceF: (v: string) => void; setBedsF: (v: string) => void;
  setBathsF: (v: string) => void; setSqftF: (v: string) => void;
  setTypeF: (v: string[]) => void; refreshKey: number;
}) {
  const { loading, error, account, refresh } = useContactPortfolioAccount(contact);
  const [searches, setSearches] = useState<SavedEntry[]>([]);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!account) return;
    try {
      const r = await vPortfolioApi.listSavedSearches(account.idUser) as { data?: SavedEntry[] };
      setSearches(r.data || []);
    } catch (e) { console.warn('[LiveSavedSearchesPanel]', (e as Error)?.message); }
  }, [account?.idUser]);

  useEffect(() => { if (!account) { setSearches([]); return; } void reload(); },
    [account?.idUser, reload, refreshKey]);

  const applySearch = (s: SavedEntry) => {
    const c = s.criteria as Record<string, unknown>;
    if (typeof c.price === 'string') setPriceF(c.price || '');
    if (typeof c.beds  === 'string') setBedsF(c.beds || '');
    if (typeof c.baths === 'string') setBathsF(c.baths || '');
    if (typeof c.sqft  === 'string') setSqftF(c.sqft || '');
    if (Array.isArray(c.types)) setTypeF(c.types as string[]);
  };

  const saveCurrent = async () => {
    if (!account) return;
    const name = window.prompt('Name this saved search:', 'Untitled search');
    if (!name?.trim()) return;
    setBusy(true);
    try {
      await vPortfolioApi.createSavedSearch(account.idUser, name.trim(),
        { price: priceF, beds: bedsF, baths: bathsF, sqft: sqftF, types: typeF }, 'off');
      await reload();
    } catch (e) { window.alert('Save failed: ' + ((e as Error)?.message || e)); }
    finally { setBusy(false); }
  };

  const deleteSearch = async (s: SavedEntry) => {
    if (!window.confirm(`Delete saved search "${s.callString}"?`)) return;
    setBusy(true);
    try { await vPortfolioApi.deleteSavedSearch(s.id); await reload(); }
    catch (e) { window.alert('Delete failed: ' + ((e as Error)?.message || e)); }
    finally { setBusy(false); }
  };

  const containerS: React.CSSProperties = { background: '#fef9e7', border: '1px solid var(--brand-gold)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#475569' };
  const titleS: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: 'var(--primary)', letterSpacing: .5, textTransform: 'uppercase', marginRight: 8 };

  if (loading) return <div style={containerS}><span style={titleS}>Saved Searches</span><span style={{ color: '#94a3b8' }}>Loading…</span></div>;
  if (error) return <div style={{ ...containerS, background: '#fef2f2', borderColor: '#fca5a5' }}><span style={titleS}>Saved Searches</span><span style={{ color: '#b91c1c' }}>{error}</span> <span style={{ cursor: 'pointer', textDecoration: 'underline', marginLeft: 8 }} onClick={refresh}>retry</span></div>;
  if (!account) return (
    <div style={containerS}>
      <span style={titleS}>Saved Searches</span>
      <span>{contact?.email ? <>No Portfolio account found for <b>{contact.email}</b>. They haven&apos;t registered.</> : <>No email — saved searches need a Portfolio account.</>}</span>
    </div>
  );

  const chipS: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: '#fff', border: '1px solid #d5d9e2', borderRadius: 14, fontSize: 11, fontWeight: 600, color: '#475569', marginRight: 6, marginBottom: 4 };
  return (
    <div style={containerS}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
        <span style={titleS}>Saved Searches</span>
        {searches.length === 0 ? <span style={{ color: '#94a3b8' }}>None yet — apply filters and click + Save Current.</span> : null}
        {searches.map((s) => (
          <span key={s.id} style={chipS}>
            <span style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.callString}</span>
            <span style={{ color: 'var(--primary)', cursor: 'pointer' }} onClick={() => !busy && applySearch(s)}>Apply</span>
            <span style={{ color: '#94a3b8', cursor: 'pointer' }} onClick={() => !busy && deleteSearch(s)}>×</span>
          </span>
        ))}
        <span style={{ flex: 1 }} />
        <span style={{ padding: '4px 10px', background: 'var(--primary)', color: '#fff', borderRadius: 14, fontSize: 11, fontWeight: 600, cursor: 'pointer', opacity: busy ? .6 : 1 }} onClick={() => !busy && saveCurrent()}>+ Save Current</span>
      </div>
    </div>
  );
}

// ── LivePortfolioPanel ────────────────────────────────────────────────────
function LivePortfolioPanel({ contact, hookData }: {
  contact: ContactRow;
  hookData: ReturnType<typeof useContactSavedListings>;
}) {
  const { loading, error, account, savedListings, refresh } = hookData;
  const statusCounts = savedListings.reduce((m: Record<string, number>, l) => { const k = l.status || ''; m[k] = (m[k] || 0) + 1; return m; }, {});
  const containerS: React.CSSProperties = { background: '#fef9e7', border: '1px solid var(--brand-gold)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#475569' };
  const titleS: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: 'var(--primary)', letterSpacing: .5, textTransform: 'uppercase', marginRight: 8 };
  const pillS: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', background: '#fff', border: '1px solid #d5d9e2', borderRadius: 10, fontSize: 11, fontWeight: 600, color: '#475569', marginRight: 4, marginBottom: 4 };

  if (loading) return <div style={containerS}><span style={titleS}>Live Portfolio</span><span style={{ color: '#94a3b8' }}>Loading…</span></div>;
  if (error) return <div style={{ ...containerS, background: '#fef2f2', borderColor: '#fca5a5' }}><span style={titleS}>Live Portfolio</span><span style={{ color: '#b91c1c' }}>{error}</span> <span style={{ cursor: 'pointer', textDecoration: 'underline', marginLeft: 8 }} onClick={refresh}>retry</span></div>;
  if (!account) return (
    <div style={containerS}>
      <span style={titleS}>Live Portfolio</span>
      <span>{contact?.email ? <>No Portfolio account found for <b>{contact.email}</b>. They haven&apos;t registered on a Portfolio website yet.</> : <>No email — Portfolio accounts are matched by email.</>}</span>
      <span style={{ cursor: 'pointer', textDecoration: 'underline', marginLeft: 8, color: 'var(--primary)' }} onClick={refresh}>refresh</span>
    </div>
  );
  return (
    <div style={containerS}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <span style={titleS}>Live Portfolio</span>
        <span style={pillS}>🏠 {savedListings.length} saved listing{savedListings.length === 1 ? '' : 's'}</span>
        {Object.entries(statusCounts).map(([s, c]) => <span key={s} style={{ ...pillS, background: '#f5f3ff' }}>{s}: {c}</span>)}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 10, color: '#94a3b8' }}>user {account.idUser}…</span>
        <span style={{ cursor: 'pointer', textDecoration: 'underline', marginLeft: 8, color: 'var(--primary)', fontSize: 11 }} onClick={refresh}>refresh</span>
      </div>
    </div>
  );
}

// ── ListingDetailOverlay ──────────────────────────────────────────────────
function ListingDetailOverlay({ listing, imgIdx, onClose, contact, onLogActivity, selected, onToggleSelect }: {
  listing: Listing; imgIdx: number; onClose: () => void;
  contact: ContactRow; onLogActivity?: (rec: ActivityRow & { cid: string }) => void;
  selected: boolean; onToggleSelect: () => void;
}) {
  const [actMenu, setActMenu] = useState(false);
  const [actModal, setActModal] = useState<{ action: 'call' | 'tour' | 'meeting' | 'sms' | 'task' } | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (actModal || emailOpen) return; if (actMenu) setActMenu(false); else onClose(); }
    };
    document.addEventListener('keydown', fn);
    return () => document.removeEventListener('keydown', fn);
  }, [actMenu, actModal, emailOpen, onClose]);

  const price = listing.price; const sqft = listing.sqft;
  const pricePerSqft = Math.round(price / Math.max(1, sqft));
  const monthlyFees = Math.round(price * 0.0007);
  const monthlyTaxes = Math.round(price * 0.0004);
  const annualTaxes = monthlyTaxes * 12;
  const acres = Math.max(1, Math.floor(sqft / 4000));
  const fullBaths = listing.baths;
  const partialBaths = Math.max(0, Math.floor(listing.baths / 2) - 1);
  const seed = (listing.id || 'xx').charCodeAt(0);
  const yearBuilt = 2004 + (seed % 16);
  const daysPosted = 20 + (seed % 55);
  const listingNo = 'AHC' + (listing.id || 'xxxxx').slice(0, 5).toUpperCase();
  const schoolDist = 'School District ' + (1 + (seed % 9));
  const imgUrl = LISTING_IMGS_LG[(imgIdx || 0) % LISTING_IMGS_LG.length];
  const fmtP = (p: number) => '$' + p.toLocaleString();
  const seed2 = ((listing.id || 'yy').charCodeAt(1) || 50);
  const dt2 = String(1 + (seed2 % 12)).padStart(2, '0') + '-' + String(1 + (seed2 % 28)).padStart(2, '0') + '-24';
  const desc = 'A Home by the Sea. Experience the magic of Mediterranean Revival architecture in one of Coconut Grove’s most exclusive enclaves. Timeless elegance & unparalleled craftsmanship, “Villa Serenita” delivers an unrivaled South Florida lifestyle. Designed by DeGarmo in 1929, restored by Portuondo-Perotti & re-envisioned by AD100 Bunny Williams in 2023, this Grand Dame of the Golden Age stands unrivaled as a testament to Miami’s rich architectural heritage. Highlighted by films & national publications in which it has been featured over the years. The lush grounds overlooking the sparkling waters of Biscayne Bay were completed by award-winning SMI Landscape Architects—perfect for hosting lavish gatherings & unforgettable soirées, this A Home by the Sea. Experience the magic of';
  const amenities = ['Terrace', 'Doorman', 'Elevator', 'Terrace', 'Fireplace', 'Tennis Court', 'Tennis Court', 'Gated Entry', 'Garage', 'Central A/C', 'Ocean View', 'Doorman'];
  const agents = ['Nick Antonio', 'Mary Anderson', 'Joe Robertson', 'Sophie Nichols', 'David Chen'];

  const CARD: React.CSSProperties = { background: '#fff', borderRadius: 10, border: '1px solid #d5d9e2', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,.04)' };
  const HDR_BAR: React.CSSProperties = { display: 'flex', alignItems: 'center', padding: '6px 16px', background: '#eef1f6', minHeight: 42, boxSizing: 'border-box', borderBottom: '1px solid #d5d9e2', borderRadius: '9px 9px 0 0' };
  const HDR_LBL: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.5px' };

  const SHdr = ({ t, ic }: { t: string; ic?: string }) => (
    <div style={{ ...HDR_BAR, gap: 6 }}>{ic && <Ic name={ic} size={14} style={{ color: '#94a3b8' }} />}<span style={HDR_LBL}>{t}</span></div>
  );
  const Row = ({ label, value, idx, last }: { label: string; value: React.ReactNode; idx: number; last?: boolean }) => (
    <div style={{ display: 'flex', alignItems: 'center', padding: '0 16px', minHeight: 42, background: idx % 2 ? '#f9fafb' : '#fff', borderBottom: last ? 'none' : '1px solid #e5e7eb' }}>
      <span style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.4px', width: 110, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 13, color: '#64748b', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  );
  const StatBox = ({ label, value, icon, centered, tooltip }: { label: string; value: React.ReactNode; icon?: React.ReactNode; centered?: boolean; tooltip?: string }) => {
    const [hov, setHov] = useState(false);
    return (
      <div style={{ position: 'relative', flexShrink: 0, width: 120 }}>
        <span style={{ position: 'absolute', bottom: '100%', left: 0, right: 0, textAlign: centered ? 'center' : 'left', fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,.45)', textTransform: 'uppercase', letterSpacing: '.4px', lineHeight: 1, marginBottom: 8, opacity: hov ? 1 : 0, transition: 'opacity .15s', pointerEvents: 'none', paddingLeft: centered ? 0 : 10 }}>{label}</span>
        <div title={tooltip || label} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 34, boxSizing: 'border-box', padding: '0 10px', background: '#1a2029', border: '1px solid #354560', borderRadius: 6, justifyContent: centered ? 'center' : 'flex-start', cursor: 'pointer' }}>
          {icon && <span style={{ display: 'inline-flex', alignItems: 'center', color: 'rgba(255,255,255,.7)', fontSize: 0 }}>{icon}</span>}
          <span style={{ fontSize: 11, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: centered ? undefined : 1, marginTop: -1 }}>{value}</span>
        </div>
      </div>
    );
  };
  const HActBtn = ({ label, ic, active, onClick }: { label: string; ic: string; active?: boolean; onClick?: () => void }) => {
    const [hov, setHov] = useState(false);
    const bg = active ? '#fff' : (hov ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.10)');
    const col = active ? '#374766' : (hov ? '#fff' : 'rgba(255,255,255,.6)');
    return (
      <div style={{ position: 'relative' }} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
        <span style={{ position: 'absolute', bottom: '100%', left: '50%', transform: 'translateX(-50%)', fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,.45)', letterSpacing: '.3px', lineHeight: 1, marginBottom: 6, opacity: hov ? 1 : 0, transition: 'opacity .15s', pointerEvents: 'none', whiteSpace: 'nowrap', textTransform: 'uppercase' }}>{label}</span>
        <div onClick={onClick} style={{ width: 30, height: 30, borderRadius: 6, background: bg, border: '1px solid rgba(255,255,255,.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: col, transition: 'all .15s' }}><Ic name={ic} size={14} /></div>
      </div>
    );
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#fff', zIndex: 400, display: 'flex', flexDirection: 'column' }} onClick={() => { if (actMenu) setActMenu(false); }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }} onClick={(e) => e.stopPropagation()}>

        {/* Hero — gradient + stat boxes + action buttons (matches contact detail) */}
        <div style={{ background: '#354560', flexShrink: 0 }}><div style={{ background: 'linear-gradient(to bottom, #1a2029, #354560)', padding: '25px 22px', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#fff', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{listing.addr}</div>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.55)', marginTop: 1 }}>{listing.city}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
              <StatBox label="Status" value="New Listing" icon={<Ic name="Home" size={12} />} tooltip="Listing status" />
              {listing.laDt && <StatBox label="Last Active" value={listing.laDt} icon={<Ic name="Calendar" size={12} />} centered tooltip="Last active date" />}
              <StatBox label="Call" value={dt2} icon={<Ic name="Phone" size={12} />} centered tooltip="Call listing agent" />
              <StatBox label="Website" value="Website" icon={<Ic name="Plus" size={12} />} centered tooltip="Open listing website" />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, justifyContent: 'flex-end' }}>
              <HActBtn label="Like" ic="ThumbsUp" />
              <HActBtn label="Select" ic={selected ? 'CheckSquare' : 'Square'} active={selected} onClick={onToggleSelect} />
              <div style={{ position: 'relative' }}>
                <HActBtn label="Actions" ic={actMenu ? 'X' : 'Activity'} active={actMenu} onClick={() => setActMenu((v) => !v)} />
                {actMenu && (
                  <div style={{ position: 'absolute', top: 'calc(100% + 4px)', right: 0, background: '#fff', borderRadius: 10, boxShadow: '0 12px 32px rgba(0,0,0,.15), 0 0 0 1px rgba(var(--primary-rgb),.08)', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.18))', zIndex: 200, width: 130, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ background: 'var(--primary)', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Actions</span>
                    </div>
                    <div>
                      {QUICK_ACTS.map((a, idx) => (
                        <div key={a.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', cursor: 'pointer', fontSize: 12, fontWeight: 400, color: TXT, transition: 'all .15s', borderBottom: idx < QUICK_ACTS.length - 1 ? '1px solid #e8eaef' : 'none' }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; e.currentTarget.style.fontWeight = '600'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = ''; e.currentTarget.style.fontWeight = '400'; }}
                          onClick={() => { setActMenu(false); if (a.key === 'email') setEmailOpen(true); else setActModal({ action: a.key as 'call' | 'tour' | 'meeting' | 'sms' | 'task' }); }}>
                          {a.icon()}{a.label}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <HActBtn label="Preview" ic="Eye" />
              <div onClick={onClose} style={{ width: 30, height: 30, borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'rgba(255,255,255,.7)', marginLeft: 4 }} onMouseEnter={(e) => (e.currentTarget.style.color = '#fff')} onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,.7)')}><Ic name="X" size={18} /></div>
            </div>
          </div>
        </div></div>

        {/* Content — 4-column card grid */}
        <div style={{ flex: 1, overflow: 'auto', minHeight: 0, padding: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 24 }}>

            <div style={{ ...CARD, background: '#e2e8f0', position: 'relative', minHeight: 280 }}>
              <img src={imgUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            </div>

            <div style={CARD}>
              <SHdr t="Size" ic="Home" />
              <Row idx={0} label="Bedrooms" value={listing.beds} />
              <Row idx={1} label="Bathrooms" value={fullBaths} />
              <Row idx={2} label="Full Baths" value={fullBaths} />
              <Row idx={3} label="Partial Baths" value={partialBaths} />
              <Row idx={4} label="Square Feet" value={sqft.toLocaleString()} />
              <Row idx={5} label="Acres" value={acres} last />
            </div>

            <div style={CARD}>
              <SHdr t="Financial" ic="DollarSign" />
              <Row idx={0} label="Price" value={fmtP(price)} />
              <Row idx={1} label="Price / Sq Ft" value={fmtP(pricePerSqft)} />
              <Row idx={2} label="Monthly Fees" value={fmtP(monthlyFees)} />
              <Row idx={3} label="Monthly Taxes" value={fmtP(monthlyTaxes)} />
              <Row idx={4} label="Annual Taxes" value={fmtP(annualTaxes)} />
              <Row idx={5} label="Acres" value={acres} last />
            </div>

            <div style={CARD}>
              <SHdr t="Details" ic="Tag" />
              <Row idx={0} label="Type" value={listing.type} />
              <Row idx={1} label="Schools" value={schoolDist} />
              <Row idx={2} label="Year Built" value={yearBuilt} />
              <Row idx={3} label="Listing ID" value={listingNo} />
              <Row idx={4} label="Days Posted" value={daysPosted} />
              <Row idx={5} label="Acres" value={acres} last />
            </div>

            <div style={CARD}>
              <SHdr t="Douglas Elliman" ic="Users" />
              {agents.map((a, i) => (
                <div key={i} style={{ padding: '0 16px', minHeight: 42, display: 'flex', alignItems: 'center', background: i % 2 ? '#f9fafb' : '#fff', borderBottom: i < agents.length - 1 ? '1px solid #e5e7eb' : 'none', fontSize: 13, color: '#64748b' }}>{a}</div>
              ))}
            </div>

            <div style={{ gridColumn: 'span 2', ...CARD }}>
              <SHdr t="Description" ic="List" />
              <div style={{ padding: '14px 16px', fontSize: 12.5, color: TXT, lineHeight: 1.7 }}>{desc}</div>
            </div>

            <div style={CARD}>
              <SHdr t="Amenities" ic="Sparkles" />
              <div style={{ padding: '14px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 12px' }}>
                {amenities.map((a, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: TXT }}>
                    <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--primary)', flexShrink: 0 }} />{a}
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      </div>

      {emailOpen && (
        <EmailComposer contact={contact as { id: string; name: string; email?: string }} onClose={() => setEmailOpen(false)}
          onLog={(rec) => { onLogActivity?.(rec as unknown as ActivityRow & { cid: string }); setEmailOpen(false); }} />
      )}
      {actModal && (
        <ActivityModal contact={contact as { id: string; name: string }} action={actModal.action} zIndex={1100}
          onClose={() => setActModal(null)} onLog={(rec) => { onLogActivity?.(rec as unknown as ActivityRow & { cid: string }); }} />
      )}
    </div>
  );
}

// ── BulkPane stubs (Suggest, Email, Print) ────────────────────────────────
// Full pane implementations mirror TourPane but target different workflows.
// They're included as working shells (contact + listing selection in the header,
// close button, action placeholder) so agents can see which listings they've
// multi-selected without losing context.
function BulkPaneShell({ title, icon, contact, selectedListings, onRemove, onClose, children }: {
  title: string; icon: string; contact: ContactRow;
  selectedListings: Listing[]; onRemove: (id: string) => void;
  onClose: () => void; children?: React.ReactNode;
}) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 2000, display: 'flex', pointerEvents: 'none' }}>
      <div style={{ width: 'min(680px,100vw)', height: '100%', background: '#f4f6fb', boxShadow: '18px 0 48px rgba(15,23,32,.2)', display: 'flex', flexDirection: 'column', pointerEvents: 'auto' }}>
        <div style={{ background: 'var(--primary)', padding: '0 18px', height: 52, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <Ic name={icon} size={14} style={{ color: '#fff' }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', textTransform: 'uppercase', letterSpacing: '.3px' }}>{title}</span>
          <span style={{ flex: 1 }} />
          <div style={{ cursor: 'pointer', color: 'rgba(255,255,255,.8)' }} onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        <div style={{ padding: '16px 20px', flex: 1, overflow: 'auto' }}>
          <div style={{ fontSize: 12, color: TXTSUB, marginBottom: 12 }}>Buyer: <b style={{ color: TXTNAME }}>{contact.name}</b></div>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: TXTSUB, textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 6 }}>
              Selected Listings ({selectedListings.length})
            </div>
            {selectedListings.map((l, i) => (
              <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid #e5e7eb' }}>
                <img src={LISTING_IMGS[i % LISTING_IMGS.length]} alt="" style={{ width: 48, height: 34, objectFit: 'cover', borderRadius: 4 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: TXTNAME, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: TXTSUB }}>${l.price.toLocaleString()}</div>
                </div>
                <div style={{ cursor: 'pointer', color: TXTSUB }} onClick={() => onRemove(l.id)}><Ic name="X" size={12} /></div>
              </div>
            ))}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}


// ── ListingsBulkBar ───────────────────────────────────────────────────────
// Verbatim port of crm/js/listings.jsx:1270 — dark #1A1A1A bar, 2px indigo
// top border, gold count badge + "LISTINGS", four uppercase bordered action
// buttons (indigo icon → gold on hover), and a square ✕ clear button.
function ListingsBulkBar({ count, onClear, onAction }: {
  count: number; onClear: () => void; onAction: (key: string) => void;
}) {
  const BB = '#1A1A1A', BBD = '#000', BBB = '#414141', BAC = 'var(--brand-gold)', BIC = 'var(--icon-indigo)';
  const actions: Array<{ key: string; label: string; icon: string; sz: number }> = [
    { key: 'suggest', label: 'Suggest', icon: 'ThumbsUp', sz: 15 },
    { key: 'email', label: 'Email', icon: 'Mail', sz: 15 },
    { key: 'tour', label: 'Tour', icon: 'Compass', sz: 15 },
    { key: 'print', label: 'Print', icon: 'Print', sz: 15 },
  ];
  const btnBase: React.CSSProperties = { height: 36, minWidth: 132, padding: '0 14px', borderRadius: 5, border: '1px solid ' + BBB, background: BB, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 11, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', cursor: 'pointer', transition: 'all .15s' };
  const sqBase: React.CSSProperties = { width: 36, height: 36, borderRadius: 5, border: '1px solid ' + BBB, background: BB, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, transition: 'all .15s' };
  const hoverOn = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = BBD; e.currentTarget.style.color = BAC; const ic = e.currentTarget.querySelector<HTMLElement>('.lb-ic'); if (ic) ic.style.color = BAC; };
  const hoverOff = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = BB; e.currentTarget.style.color = '#fff'; const ic = e.currentTarget.querySelector<HTMLElement>('.lb-ic'); if (ic) ic.style.color = BIC; };
  const sqHoverOn = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = BBD; e.currentTarget.style.color = BAC; };
  const sqHoverOff = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = BB; e.currentTarget.style.color = '#fff'; };
  return (
    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1100, padding: '18px 34px', background: BB, borderTop: '2px solid var(--primary)', display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <div style={{ minWidth: 24, height: 24, borderRadius: 999, background: BAC, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 7px', fontSize: 11, fontWeight: 700, color: BB, lineHeight: 1 }}>{count}</div>
        <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.04em', textTransform: 'uppercase' }}>Listings</span>
      </div>
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap' }}>
        {actions.map((a) => (
          <button key={a.key} type="button" onClick={() => onAction(a.key)} style={btnBase} onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
            <span className="lb-ic" style={{ display: 'flex', alignItems: 'center', color: BIC, transition: 'color .15s' }}><Ic name={a.icon} size={a.sz} /></span>
            <span>{a.label}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onClear} style={sqBase} onMouseEnter={sqHoverOn} onMouseLeave={sqHoverOff}>
        <Ic name="X" size={16} />
      </button>
    </div>
  );
}

// ── Save Search Modal ─────────────────────────────────────────────────────
function SaveSearchModal({
  account, filters, onSaved, onClose,
}: {
  account: PortfolioUser | null;
  filters: { priceF: RangeVal; bedsF: string; bathsF: string; sqftF: RangeVal; typeF: string[] };
  onSaved: () => void; onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [alert, setAlert] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!title.trim() || !account) return;
    setBusy(true);
    try {
      await vPortfolioApi.createSavedSearch(account.idUser, title.trim(),
        { price: filters.priceF, beds: filters.bedsF, baths: filters.bathsF, sqft: filters.sqftF, types: filters.typeF },
        alert ? 'daily' : 'off');
      onSaved(); onClose();
    } catch (e) { window.alert('Save failed: ' + ((e as Error)?.message || e)); }
    finally { setBusy(false); }
  };
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 400, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: 'var(--primary)', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff" stroke="#fff" strokeWidth="2" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', textTransform: 'uppercase', letterSpacing: '.3px' }}>Save Search</span>
          <span style={{ flex: 1 }} />
          <div style={{ cursor: 'pointer', color: 'rgba(255,255,255,.8)' }} onClick={onClose}><Ic name="X" size={14} /></div>
        </div>
        <div style={{ padding: '20px 24px' }}>
          <label style={{ display: 'block', fontSize: 10, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 8 }}>Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="Untitled Search"
            style={{ width: '100%', height: 36, border: '1px solid #d4d4e8', borderRadius: 6, padding: '0 12px', fontSize: 13, color: '#334155', outline: 'none', fontFamily: "'Open Sans',sans-serif", boxSizing: 'border-box', marginBottom: 16 }} />
          <div onClick={() => setAlert(!alert)} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '6px 0', fontSize: 13, color: '#334155' }}>
            <div style={{ width: 16, height: 16, borderRadius: 3, border: '1px solid ' + (alert ? 'var(--primary)' : '#d1d5db'), background: alert ? 'var(--primary)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {alert && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"><polyline points="20 6 9 17 4 12" /></svg>}
            </div>
            <span>Activate Email Alert</span>
          </div>
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', padding: '0 20px', height: 58, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button disabled={!title.trim() || busy || !account} onClick={save}
            style={{ height: 32, padding: '0 20px', borderRadius: 6, border: '1px solid #d5d9e2', background: '#fff', fontSize: 11, fontWeight: 600, color: !title.trim() || busy || !account ? '#cbd5e1' : 'var(--primary)', cursor: !title.trim() || busy || !account ? 'not-allowed' : 'pointer', textTransform: 'uppercase', letterSpacing: '.04em' }}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── ListingRow (shared between Listings + Portfolio tabs) ─────────────────
function ListingRow({
  listing, index, isLast, isSel, onToggleSel, effPflio, onPflioChange, onOpenDetail,
  contact, isLastRow, onQuickAction, onMessage, onViewPublic, unread,
}: {
  listing: Listing; index: number; isLast: boolean; isSel: boolean;
  onToggleSel: () => void; effPflio: string; onPflioChange: (v: string) => void;
  onOpenDetail: () => void; contact: ContactRow; isLastRow: boolean;
  onQuickAction?: (c: ContactRow, key: QuickActionKey) => void;
  onMessage?: () => void; onViewPublic?: () => void; unread?: boolean;
}) {
  const LBC = '#d5d9e2';
  const ltdBase: React.CSSProperties = { fontSize: 13, color: TXT, boxShadow: 'inset 0 -1px 0 #e5e7eb' };
  const ltdFirst: React.CSSProperties = { boxShadow: `inset 1px 0 0 ${LBC}, inset 0 -1px 0 #e5e7eb` };
  const ltdLast: React.CSSProperties = { boxShadow: `inset -1px 0 0 ${LBC}, inset 0 -1px 0 #e5e7eb` };
  const ltdFirstL: React.CSSProperties = { boxShadow: `inset 1px 0 0 ${LBC}, inset 0 -1px 0 ${LBC}`, borderRadius: '0 0 0 8px' };
  const ltdLastL: React.CSSProperties = { boxShadow: `inset -1px 0 0 ${LBC}, inset 0 -1px 0 ${LBC}`, borderRadius: '0 0 8px 0' };
  const ltdMidL: React.CSSProperties = { boxShadow: `inset 0 -1px 0 ${LBC}` };
  const fst = isLastRow ? ltdFirstL : ltdFirst;
  const lst = isLastRow ? ltdLastL : ltdLast;
  const mid = isLastRow ? ltdMidL : {};
  void isLast; // used by parent for last-item logic
  void contact;
  return (
    <tr className={'trow' + (index % 2 ? ' trow-even' : '')}>
      <td style={{ ...ltdBase, padding: '12.5px 0', textAlign: 'center', ...fst }}>
        <div className={'tbl-chk' + (isSel ? ' checked' : '')} onClick={onToggleSel}>
          {isSel ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
            : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
        </div>
      </td>
      <td style={{ ...ltdBase, padding: '12.5px 8px', ...mid }}>
        <ListingThumbHover listing={listing} imgIndex={index} />
      </td>
      <td style={{ ...ltdBase, overflow: 'hidden', ...mid }}>
        <div onClick={onOpenDetail} style={{ fontWeight: 600, color: TXTNAME, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{listing.addr}</div>
        <div style={{ fontSize: 11, color: TXTSUB }}>{listing.city}</div>
      </td>
      <td style={{ ...ltdBase, ...mid, fontWeight: 600, color: TXT, fontSize: 12, whiteSpace: 'nowrap', textAlign: 'right' }}>${listing.price.toLocaleString()}</td>
      <td style={{ ...ltdBase, ...mid, fontSize: 12, textAlign: 'center' }}>{listing.beds}</td>
      <td style={{ ...ltdBase, ...mid, fontSize: 12, textAlign: 'center' }}>{listing.baths}</td>
      <td style={{ ...ltdBase, ...mid, fontSize: 12, textAlign: 'center' }}>{listing.sqft.toLocaleString()}</td>
      <td style={{ ...ltdBase, ...mid, fontSize: 12, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{listing.type}</td>
      <td style={{ ...ltdBase, ...mid, textAlign: 'center', fontSize: 12 }}>{listing.status}</td>
      <td style={{ ...ltdBase, ...mid, overflow: 'visible' }}>
        <PflioCell value={effPflio} onUpdate={onPflioChange} />
      </td>
      <td style={{ ...ltdBase, ...mid, fontSize: 11, color: TXTSUB, whiteSpace: 'nowrap' }}>
        {listing.laIc && listing.laDt ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: TXTSUB, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <span style={{ display: 'inline-flex', color: TXTSUB, flexShrink: 0 }}><ActIc type={LAIC_TO_TYPE[listing.laIc] || 'Email'} size={12} /></span>
            {listing.laDt} {listing.laAct}
          </div>
        ) : null}
      </td>
      <td style={{ ...ltdBase, padding: '10px 14px 10px 36px', ...lst }}>
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
          {onQuickAction && <QuickActions contact={contact} onAction={onQuickAction} />}
          <div className="aicon" title="Message" onClick={(e) => { e.stopPropagation(); onMessage?.(); }} style={{ position: 'relative' }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /></svg>
            {unread ? <span style={{ position: 'absolute', top: -3, right: -3, width: 9, height: 9, borderRadius: '50%', background: 'var(--danger)', border: '1.5px solid #fff' }} /> : null}
          </div>
          <div className="aicon" title="View on public site" onClick={(e) => { e.stopPropagation(); onViewPublic ? onViewPublic() : onOpenDetail(); }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
          </div>
        </div>
      </td>
    </tr>
  );
}

// ── MapView ────────────────────────────────────────────────────────────────
type MapTab = 'location' | 'map' | 'draw' | 'radius';
function MapView({ listings }: { listings: Listing[] }) {
  const [mapTab, setMapTab] = useState<MapTab>('location');
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const boundaryRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      if (!mapDivRef.current) return;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      const map = L.map(mapDivRef.current, { zoomControl: false }).setView([40.7128, -73.9352], 11);
      L.control.zoom({ position: 'bottomleft' }).addTo(map);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a>',
      }).addTo(map);
      listings.forEach((l, i) => {
        const lat = 40.7128 + Math.sin(i * 2.37 + 0.5) * 0.11;
        const lng = -73.9352 + Math.cos(i * 1.89 + 1.2) * 0.16;
        const price = l.price >= 1000000 ? (Math.round(l.price / 100000) / 10) + 'M' : Math.round(l.price / 1000) + 'K';
        const icon = L.divIcon({ className: '', html: `<div style="background:var(--primary,var(--primary));color:#fff;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;border:2px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.28);cursor:pointer">${price}</div>`, iconSize: [36, 36], iconAnchor: [18, 18] });
        L.marker([lat, lng], { icon }).bindPopup(`<b style="font-size:12px">${l.addr}</b><br/><span style="color:var(--primary);font-weight:600">$${l.price.toLocaleString()}</span><br/><small>${l.beds}bd · ${l.baths}ba · ${l.sqft.toLocaleString()} sqft</small>`).addTo(map);
      });
      mapRef.current = map;
    }, 80);
    return () => { clearTimeout(t); if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } };
  }, [listings]);

  // NYC boundary overlay
  useEffect(() => {
    if (mapTab !== 'location') { if (boundaryRef.current && mapRef.current) { boundaryRef.current.remove(); boundaryRef.current = null; } return; }
    let cancelled = false;
    const tryLoad = () => {
      if (cancelled || !mapRef.current) { if (!cancelled) setTimeout(tryLoad, 100); return; }
      fetch('https://raw.githubusercontent.com/dwillis/nyc-maps/master/boroughs.geojson')
        .then((r) => r.json())
        .then((data) => {
          if (cancelled || !mapRef.current) return;
          boundaryRef.current = L.geoJSON(data as Parameters<typeof L.geoJSON>[0], { style: { color: '#3b5bdb', weight: 2.5, fillColor: '#6685e0', fillOpacity: 0.25 } }).addTo(mapRef.current!);
        }).catch(() => { });
    };
    tryLoad();
    return () => { cancelled = true; if (boundaryRef.current) { boundaryRef.current.remove(); boundaryRef.current = null; } };
  }, [mapTab]);

  const MAP_TABS: Array<{ key: MapTab; label: string }> = [
    { key: 'location', label: 'Location' },
    { key: 'map', label: 'Map' },
    { key: 'draw', label: 'Draw' },
    { key: 'radius', label: 'Radius' },
  ];

  return (
    <div style={{ flex: 1, borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1000, display: 'flex' }}>
        {MAP_TABS.map((t, i) => (
          <div key={t.key} onClick={() => setMapTab(t.key)}
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '10px 0', cursor: 'pointer', fontSize: 11, fontWeight: 600, letterSpacing: '.4px', textTransform: 'uppercase', color: '#fff', background: mapTab === t.key ? 'rgba(0,0,0,1)' : 'rgba(0,0,0,.7)', borderRight: i < 3 ? '1px solid rgba(255,255,255,.08)' : 'none', userSelect: 'none' }}>
            {t.label}
          </div>
        ))}
      </div>
      {mapTab === 'draw' && <div style={{ position: 'absolute', top: 44, left: 0, right: 0, zIndex: 1000, background: 'rgba(145,161,193,.75)', padding: '9px 16px', textAlign: 'center', fontSize: 11.5, fontWeight: 500, color: '#e2e8f0' }}>Click Map To Add Polygon Points</div>}
      {mapTab === 'radius' && <div style={{ position: 'absolute', top: 44, left: 0, right: 0, zIndex: 1000, background: 'rgba(145,161,193,.75)', padding: '9px 16px', textAlign: 'center', fontSize: 11.5, fontWeight: 500, color: '#e2e8f0' }}>Drag Radius Handle To Adjust Search Area</div>}
      <div ref={mapDivRef} style={{ position: 'absolute', inset: 0 }} />
    </div>
  );
}

// ── FullListingsTable ─────────────────────────────────────────────────────
// Shared sort comparator (mirrors crm/js/listings.jsx — pflio/unknown keys
// fall through to address order).
function sortListings(rows: Listing[], sk: string, sd: 'asc' | 'desc'): Listing[] {
  const d = sd === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sk === 'price') return d * (a.price - b.price);
    if (sk === 'beds') return d * (a.beds - b.beds);
    if (sk === 'sqft') return d * (a.sqft - b.sqft);
    if (sk === 'type') return d * a.type.localeCompare(b.type);
    if (sk === 'laAct') return d * a.laAct.localeCompare(b.laAct);
    return d * a.addr.localeCompare(b.addr);
  });
}

function FullListingsTable({ listings, sel, onToggleSel, onSelectAll, effPflioFn, onPflioChange, onOpenDetail, contact, onQuickAction, onMessage, onViewPublic, unreadSet, sortKey, sortDir, onSort }: {
  listings: Listing[]; sel: Set<string>;
  onToggleSel: (id: string) => void; onSelectAll: () => void;
  effPflioFn: (l: Listing) => string; onPflioChange: (l: Listing, v: string) => void;
  onOpenDetail: (l: Listing, idx: number) => void; contact: ContactRow;
  onQuickAction?: (c: ContactRow, key: QuickActionKey) => void;
  onMessage?: (l: Listing) => void; onViewPublic?: (l: Listing) => void;
  unreadSet?: Set<string>;
  sortKey?: string; sortDir?: 'asc' | 'desc'; onSort?: (k: string) => void;
}) {
  const LBC = '#d5d9e2';
  const thBase: React.CSSProperties = { padding: '12px 16px', fontSize: 11, fontWeight: 600, color: TXTSUB, background: '#eef1f6', textAlign: 'left', whiteSpace: 'nowrap', letterSpacing: '.5px', textTransform: 'uppercase', position: 'sticky', top: 0, zIndex: 10, boxShadow: `inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}` };
  const all = listings.length > 0 && listings.every((l) => sel.has(l.id));
  // Sort-arrow (only the active column shows it) — mirrors legacy thArr.
  const arr = (col: string) => { const a = sortKey === col; return <span style={{ display: 'inline-flex', color: a ? 'var(--primary)' : '#cbd5e1', transform: a && sortDir === 'desc' ? 'rotate(180deg)' : '', opacity: a ? 1 : 0, transition: 'opacity .12s' }}><Ic name="ChevronDown" size={11} /></span>; };
  // Sortable header cell — clickable + arrow when onSort is provided; static otherwise.
  const sortTh = (col: string, label: string, align: 'left' | 'right' | 'center' = 'left') => onSort
    ? <th style={{ ...thBase, textAlign: align, cursor: 'pointer', userSelect: 'none' }} onClick={() => onSort(col)}><div style={{ display: 'flex', alignItems: 'center', gap: 3, justifyContent: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start' }}>{label} {arr(col)}</div></th>
    : <th style={{ ...thBase, textAlign: align }}>{label}</th>;
  return (
    <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', minWidth: 940 }}>
      <colgroup><col style={{ width: 40 }} /><col style={{ width: 64 }} /><col style={{ width: 240 }} /><col style={{ width: 120 }} /><col /><col /><col /><col /><col /><col /><col /><col style={{ width: 120 }} /></colgroup>
      <thead><tr>
        <th style={{ ...thBase, padding: '12px 0', textAlign: 'center', cursor: 'pointer', borderRadius: '8px 0 0 0', boxShadow: `inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset 1px 0 0 ${LBC}` }} onClick={onSelectAll}>
          <div className={'tbl-chk' + (all ? ' checked' : '')}>{all ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg> : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}</div>
        </th>
        <th style={{ ...thBase, padding: '12px 8px' }} />
        {sortTh('addr', 'Address')}
        {sortTh('price', 'Price', 'right')}
        {sortTh('beds', 'Beds', 'center')}
        <th style={{ ...thBase, textAlign: 'center' }}>Baths</th>
        {sortTh('sqft', 'Sq Ft', 'center')}
        {sortTh('type', 'Type', 'center')}
        <th style={{ ...thBase, textAlign: 'center' }}>Status</th>
        {sortTh('pflio', 'Portfolio')}
        {sortTh('laAct', 'Last Action')}
        <th style={{ ...thBase, padding: '12px 14px 12px 6px', borderRadius: '0 8px 0 0', boxShadow: `inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset -1px 0 0 ${LBC}` }} />
      </tr></thead>
      <tbody>
        {listings.map((l, i) => (
          <ListingRow key={l.id} listing={l} index={i} isLast={i === listings.length - 1} isLastRow={i === listings.length - 1}
            isSel={sel.has(l.id)} onToggleSel={() => onToggleSel(l.id)}
            effPflio={effPflioFn(l)} onPflioChange={(v) => onPflioChange(l, v)}
            onOpenDetail={() => onOpenDetail(l, i)} contact={contact}
            onQuickAction={onQuickAction} onMessage={onMessage ? () => onMessage(l) : undefined} onViewPublic={onViewPublic ? () => onViewPublic(l) : undefined} unread={unreadSet?.has(l.id)} />
        ))}
      </tbody>
    </table>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// ListingsTab
// ══════════════════════════════════════════════════════════════════════════
export function ListingsTab({
  contact, onLogActivity, onQuickAction,
  priceF, setPriceF, bedsF, setBedsF, bathsF, setBathsF, sqftF, setSqftF,
  typeF, setTypeF, listingLocations,
}: {
  contact: ContactRow;
  onLogActivity?: (rec: ActivityRow & { cid: string }) => void;
  onQuickAction?: (c: ContactRow, key: QuickActionKey) => void;
  // Filter state owned by ContactDetail and shared with <ListingsToolbar>.
  priceF: RangeVal; setPriceF: (v: RangeVal) => void;
  bedsF: string; setBedsF: (v: string) => void;
  bathsF: string; setBathsF: (v: string) => void;
  sqftF: RangeVal; setSqftF: (v: RangeVal) => void;
  typeF: string[]; setTypeF: (v: string[]) => void;
  listingLocations: string[];
}) {
  const [vm, setVm] = useState<'list' | 'map'>('list');
  const [page, setPage] = useState(1);
  const [sk, setSk] = useState('addr');
  const [sd, setSd] = useState<'asc' | 'desc'>('asc');
  const togSort = (k: string) => { if (sk === k) setSd((d) => d === 'asc' ? 'desc' : 'asc'); else { setSk(k); setSd(k === 'addr' ? 'asc' : 'desc'); } };
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [selListing, setSelListing] = useState<Listing | null>(null);
  const [selListingIdx, setSelListingIdx] = useState(0);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savedSearch, setSavedSearch] = useState('');
  const [savedSearches, setSavedSearches] = useState<SavedEntry[]>([]);
  const [savedSearchesVersion, setSavedSearchesVersion] = useState(0);
  const [pflioMap, setPflioMap] = useState<Record<string, string>>({});
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  // Per-listing chat (row "Message" button). `chat` holds the open thread's
  // listing (null = direct); `chatMin` collapses the panel to a ChatBubble.
  const [chat, setChat] = useState<{ listing: Listing | null } | null>(null);
  const [chatMin, setChatMin] = useState(false);
  const unreadListingSet = useListingUnreadSet(contact.email || '');

  // Fetch live listings — falls back to LISTING_DATA if API unavailable.
  const { listings: apiListings } = useListingsApi('mine');

  const portfolioData = useContactSavedListings(contact);
  const { byListingId: apiByListingId, account: portfolioAccount, reloadListings } = portfolioData;

  // Saved searches for the header dropdown (mirrors crm/js/listings.jsx:1688).
  // Errors (e.g. Portfolio API down → HTML response) degrade to an empty list
  // rather than surfacing a banner — matches the legacy header behavior.
  useEffect(() => {
    if (!portfolioAccount) { setSavedSearches([]); return; }
    let cancelled = false;
    (async () => {
      try {
        const r = await vPortfolioApi.listSavedSearches(portfolioAccount.idUser) as { data?: SavedEntry[] };
        if (!cancelled) setSavedSearches(r.data || []);
      } catch (e) { if (!cancelled) console.warn('[ListingsTab savedSearches]', (e as Error)?.message); }
    })();
    return () => { cancelled = true; };
  }, [portfolioAccount?.idUser, savedSearchesVersion]);

  const applySavedSearch = (s: SavedEntry) => {
    const c = (s.criteria || {}) as Record<string, unknown>;
    setPriceF((c.price as RangeVal) || '');
    setBedsF((c.beds as string) || '');
    setBathsF((c.baths as string) || '');
    setSqftF((c.sqft as RangeVal) || '');
    setTypeF(Array.isArray(c.types) ? c.types as string[] : []);
  };
  const deleteSavedSearch = (s: SavedEntry) => {
    vPortfolioApi.deleteSavedSearch(s.id).then(() => setSavedSearchesVersion((v) => v + 1)).catch(() => {});
  };
  const openListingPublic = (l: Listing) => {
    const u = '../website/affinity_listing.html?id=' + encodeURIComponent(l.id);
    window.open(u, '_blank', 'noopener');
  };
  const messageListing = (l: Listing) => { setChat({ listing: l }); setChatMin(false); };
  const effPflio = (l: Listing) => {
    const apiRow = apiByListingId[l.id];
    if (apiRow) return fromApiStatus(apiRow.status || '');
    if (pflioMap[l.id] !== undefined) return pflioMap[l.id];
    return l.pflio;
  };
  const handlePflioChange = (listing: Listing, uiStatus: string) =>
    persistPflioChange({ listing, uiStatus, apiByListingId, portfolioAccount, setPflioMap, reloadListings, where: 'ListingsTab' });

  // Filter — legacy semantics (crm/js/listings.jsx:1737). priceF/sqftF are
  // {min,max} range objects ('' = unset); bedsF/bathsF single-select strings
  // where "4+"/"3+" mean ">= N"; typeF a multi-select array.
  const filtered = useMemo(() => {
    const r = apiListings.filter((l) => {
      if (priceF) { const min = priceF.min || 0; const max = priceF.max >= PRICE_RANGE_MAX ? Infinity : priceF.max; if (!(l.price >= min && l.price <= max)) return false; }
      if (bedsF) { if (bedsF === '4+' ? !(l.beds >= 4) : l.beds !== parseInt(bedsF, 10)) return false; }
      if (bathsF) { if (bathsF === '3+' ? !(l.baths >= 3) : l.baths !== parseInt(bathsF, 10)) return false; }
      if (sqftF) { const min = sqftF.min || 0; const max = sqftF.max >= SQFT_RANGE_MAX ? Infinity : sqftF.max; if (!(l.sqft >= min && l.sqft <= max)) return false; }
      if (Array.isArray(typeF) && typeF.length > 0 && !typeF.includes(l.type)) return false;
      return true;
    });
    return sortListings(r, sk, sd);
  }, [apiListings, priceF, bedsF, bathsF, sqftF, typeF, sk, sd]);

  useEffect(() => setPage(1), [priceF, bedsF, bathsF, sqftF, typeF]);

  const totalPgs = Math.max(1, Math.ceil(filtered.length / LD_PP));
  const pgItems = filtered.slice((page - 1) * LD_PP, page * LD_PP);
  const selectedListings = useMemo(() => apiListings.filter((l) => sel.has(l.id)), [apiListings, sel]);
  const selectedCount = sel.size;
  const togSel = (id: string) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const clearSel = () => setSel(new Set());
  const addSel = (id: string) => setSel((p) => new Set([...p, id]));
  const onSelectAll = () => {
    const all = pgItems.every((l) => sel.has(l.id));
    setSel(all ? new Set() : new Set([...sel, ...pgItems.map((l) => l.id)]));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, padding: '20px 0 0 24px', paddingBottom: selectedCount ? 74 : 0 }}>
      {/* Header — view toggle left · centered count · saved-search dropdown right
          (mirrors crm/js/listings.jsx:1853). The filter toolbar lives above in
          ContactDetail's <ListingsToolbar> band. */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 20, flexShrink: 0, paddingRight: 24 }}>
        <div style={{ flex: 1, display: 'flex', gap: 6, justifyContent: 'flex-start' }}>
          <button className={'vbtn' + (vm === 'list' ? ' on' : '')} title="List" onClick={() => setVm('list')}><Ic name="List" size={13} /></button>
          <button className={'vbtn' + (vm === 'map' ? ' on' : '')} title="Map" onClick={() => setVm('map')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" /><line x1="8" y1="2" x2="8" y2="18" /><line x1="16" y1="6" x2="16" y2="22" /></svg>
          </button>
          <button className="vbtn" title="Save Search" onClick={() => setSaveOpen(true)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
          </button>
        </div>
        <div style={{ textAlign: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>{filtered.length} Sales Listings in {listingLocations?.[0] || 'New York City'}</span>
        </div>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', paddingRight: 0 }}>
          <SavedSearchSelect value={savedSearch} onChange={setSavedSearch} searches={savedSearches} onApply={applySavedSearch} onDelete={deleteSavedSearch} />
        </div>
      </div>

      {/* Main content */}
      {vm === 'map' ? (
        <div style={{ display: 'flex', gap: 16, height: 580, overflow: 'hidden' }}>
          {/* Compact list on left */}
          <div style={{ flex: '0 0 50%', overflow: 'hidden', display: 'flex', flexDirection: 'column', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}>
            <div style={{ overflowY: 'auto', flex: 1 }}>
              <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
                <colgroup><col style={{ width: 36 }} /><col style={{ width: 56 }} /><col /><col style={{ width: 110 }} /><col style={{ width: 44 }} /><col style={{ width: 44 }} /></colgroup>
                <thead><tr>
                  <th style={{ padding: '10px 0', fontSize: 10, fontWeight: 600, color: TXTSUB, background: '#eef1f6', textAlign: 'center' }} />
                  <th style={{ padding: '10px 8px', fontSize: 10, fontWeight: 600, color: TXTSUB, background: '#eef1f6' }} />
                  <th style={{ padding: '10px 12px', fontSize: 10, fontWeight: 600, color: TXTSUB, background: '#eef1f6', textTransform: 'uppercase', letterSpacing: '.4px' }}>Address</th>
                  <th style={{ padding: '10px 12px', fontSize: 10, fontWeight: 600, color: TXTSUB, background: '#eef1f6', textTransform: 'uppercase', letterSpacing: '.4px', textAlign: 'right' }}>Price</th>
                  <th style={{ padding: '10px 6px', fontSize: 10, fontWeight: 600, color: TXTSUB, background: '#eef1f6', textTransform: 'uppercase', letterSpacing: '.4px', textAlign: 'center' }}>Bd</th>
                  <th style={{ padding: '10px 6px', fontSize: 10, fontWeight: 600, color: TXTSUB, background: '#eef1f6', textTransform: 'uppercase', letterSpacing: '.4px', textAlign: 'center' }}>Ba</th>
                </tr></thead>
                <tbody>
                  {filtered.map((l, i) => {
                    const isSel = sel.has(l.id);
                    return (
                      <tr key={l.id} className={'trow' + (i % 2 ? ' trow-even' : '')}>
                        <td style={{ padding: '10px 0', textAlign: 'center' }}>
                          <div className={'tbl-chk' + (isSel ? ' checked' : '')} onClick={() => togSel(l.id)}>
                            {isSel ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                              : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
                          </div>
                        </td>
                        <td style={{ padding: '10px 8px' }}><ListingThumbHover listing={l} imgIndex={i} thumbStyle={{ width: 40, height: 30 }} /></td>
                        <td style={{ fontSize: 12, padding: '10px 12px', overflow: 'hidden' }}>
                          <div style={{ fontWeight: 600, color: TXTNAME, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.addr}</div>
                          <div style={{ fontSize: 11, color: TXTSUB }}>{l.city}</div>
                        </td>
                        <td style={{ fontSize: 12, fontWeight: 600, color: TXT, textAlign: 'right', padding: '10px 12px', whiteSpace: 'nowrap' }}>${l.price.toLocaleString()}</td>
                        <td style={{ fontSize: 12, textAlign: 'center' }}>{l.beds}</td>
                        <td style={{ fontSize: 12, textAlign: 'center' }}>{l.baths}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <MapView listings={filtered} />
        </div>
      ) : (
        <div className="tbl-scroll" style={{ flex: 1, minHeight: 0, scrollbarGutter: 'stable' }}>
          <div style={{ paddingRight: 18 }}>
            <FullListingsTable listings={pgItems} sel={sel} onToggleSel={togSel} onSelectAll={onSelectAll}
              effPflioFn={effPflio} onPflioChange={handlePflioChange}
              onOpenDetail={(l, i) => { setSelListing(l); setSelListingIdx(i); }} contact={contact}
              onQuickAction={onQuickAction} onMessage={messageListing} onViewPublic={openListingPublic} unreadSet={unreadListingSet}
              sortKey={sk} sortDir={sd} onSort={togSort} />
            {totalPgs > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '12px 16px' }}>
                <button className="pbtn" disabled={page === 1} onClick={() => setPage((p) => p - 1)}><Ic name="ChevronLeft" size={12} /></button>
                {Array.from({ length: totalPgs }, (_, i) => i + 1).map((p) => (
                  <button key={p} className={'pbtn' + (p === page ? ' on' : '')} onClick={() => setPage(p)}>{p}</button>
                ))}
                <button className="pbtn" disabled={page === totalPgs} onClick={() => setPage((p) => p + 1)}><Ic name="ChevronRight" size={12} /></button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Overlays */}
      {selListing && (
        <ListingDetailOverlay listing={selListing} imgIdx={selListingIdx} onClose={() => setSelListing(null)}
          contact={contact} onLogActivity={onLogActivity} selected={sel.has(selListing.id)}
          onToggleSelect={() => setSel((p) => { const n = new Set(p); n.has(selListing.id) ? n.delete(selListing.id) : n.add(selListing.id); return n; })} />
      )}
      {saveOpen && (
        <SaveSearchModal account={portfolioAccount} filters={{ priceF, bedsF, bathsF, sqftF, typeF }}
          onSaved={() => setSavedSearchesVersion((v) => v + 1)} onClose={() => setSaveOpen(false)} />
      )}
      {suggestOpen && (
        <SuggestListingsPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setSuggestOpen(false)} />
      )}
      {emailOpen && (
        <EmailMarketingPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setEmailOpen(false)} />
      )}
      {printOpen && (
        <PrintMarketingPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setPrintOpen(false)} />
      )}
      {tourOpen && (
        <TourPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setTourOpen(false)} onLogActivity={onLogActivity}
          apiByListingId={apiByListingId} portfolioAccount={portfolioAccount}
          setPflioMap={setPflioMap} reloadListings={reloadListings}
          persistPflioChange={persistPflioChange}
          onSaved={() => { clearSel(); setTourOpen(false); }} />
      )}
      {selectedCount > 0 && (
        <ListingsBulkBar count={selectedCount} onClear={() => { clearSel(); setSuggestOpen(false); setEmailOpen(false); setPrintOpen(false); setTourOpen(false); }}
          onAction={(key) => { setSuggestOpen(key === 'suggest'); setEmailOpen(key === 'email'); setPrintOpen(key === 'print'); setTourOpen(key === 'tour'); }} />
      )}
      {/* Per-listing chat — slide-in panel, or a docked ChatBubble when minimized. */}
      {chat && !chatMin && (
        <ListingChatPanel listing={chat.listing} contact={contact} account={portfolioAccount}
          onClose={() => setChat(null)} onMinimize={() => setChatMin(true)} />
      )}
      {chat && chatMin && (
        <ChatBubble contact={contact} listing={chat.listing}
          onExpand={() => setChatMin(false)} onClose={() => setChat(null)} />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PortfolioTab — shows only this contact's saved listings (Portfolio API)
// ══════════════════════════════════════════════════════════════════════════
export function PortfolioTab({ contact, onLogActivity, onQuickAction }: {
  contact: ContactRow;
  onLogActivity?: (rec: ActivityRow & { cid: string }) => void;
  onQuickAction?: (c: ContactRow, key: QuickActionKey) => void;
}) {
  const [vm, setVm] = useState<'list' | 'map'>('list');
  const [page, setPage] = useState(1);
  const [sk, setSk] = useState('addr');
  const [sd, setSd] = useState<'asc' | 'desc'>('asc');
  const togSort = (k: string) => { if (sk === k) setSd((d) => d === 'asc' ? 'desc' : 'asc'); else { setSk(k); setSd(k === 'addr' ? 'asc' : 'desc'); } };
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pflioFilter, setPflioFilter] = useState('');
  const [pflioMap, setPflioMap] = useState<Record<string, string>>({});
  const [selListing, setSelListing] = useState<Listing | null>(null);
  const [selListingIdx, setSelListingIdx] = useState(0);
  const [tourOpen, setTourOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [chat, setChat] = useState<{ listing: Listing | null } | null>(null);
  const [chatMin, setChatMin] = useState(false);
  const unreadListingSet = useListingUnreadSet(contact.email || '');

  const { listings: apiListings } = useListingsApi('mine');

  const portfolioData = useContactSavedListings(contact);
  const { byListingId: apiByListingId, account: portfolioAccount, reloadListings, savedListings } = portfolioData;
  const messageListing = (l: Listing) => { setChat({ listing: l }); setChatMin(false); };
  const openListingPublic = (l: Listing) => { window.open('../website/affinity_listing.html?id=' + encodeURIComponent(l.id), '_blank', 'noopener'); };

  const effPflio = (l: Listing) => {
    const apiRow = apiByListingId[l.id];
    if (apiRow) return fromApiStatus(apiRow.status || '');
    if (pflioMap[l.id] !== undefined) return pflioMap[l.id];
    return l.pflio;
  };
  const handlePflioChange = (listing: Listing, uiStatus: string) =>
    persistPflioChange({ listing, uiStatus, apiByListingId, portfolioAccount, setPflioMap, reloadListings, where: 'PortfolioTab' });

  // The Portfolio tab shows only listings that have a portfolio status assigned.
  // effPflio precedence: live API row → local optimistic override → mock l.pflio.
  const pflioCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const l of apiListings) { const ui = effPflio(l); if (ui) c[ui] = (c[ui] || 0) + 1; }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiListings, apiByListingId, pflioMap]);

  const filtered = useMemo(() => {
    const rows = apiListings.filter((l) => {
      const ui = effPflio(l);
      if (!ui) return false;                          // only listings WITH a portfolio status
      if (pflioFilter && ui !== pflioFilter) return false;
      return true;
    });
    return sortListings(rows, sk, sd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiListings, apiByListingId, pflioMap, pflioFilter, sk, sd]);

  useEffect(() => setPage(1), [pflioFilter]);

  const totalPgs = Math.max(1, Math.ceil(filtered.length / LD_PP));
  const pgItems = filtered.slice((page - 1) * LD_PP, page * LD_PP);
  const selectedListings = useMemo(() => apiListings.filter((l) => sel.has(l.id)), [apiListings, sel]);
  const selectedCount = sel.size;
  const togSel = (id: string) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const clearSel = () => setSel(new Set());
  const addSel = (id: string) => setSel((p) => new Set([...p, id]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, padding: '20px 0 0 24px', paddingBottom: selectedCount ? 74 : 0 }}>
      {/* Toolbar — toggle left · centered count · filter right (mirrors crm/js/listings.jsx PortfolioTab).
          Legacy renders no "Live Portfolio" banner here (LivePortfolioPanel is a dead component there). */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 20, paddingRight: 24 }}>
        <div style={{ flex: 1, display: 'flex', gap: 6, justifyContent: 'flex-start' }}>
          <button className={'vbtn' + (vm === 'list' ? ' on' : '')} title="List" onClick={() => setVm('list')}><Ic name="List" size={13} /></button>
          <button className={'vbtn' + (vm === 'map' ? ' on' : '')} title="Map" onClick={() => setVm('map')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" /><line x1="8" y1="2" x2="8" y2="18" /><line x1="16" y1="6" x2="16" y2="22" /></svg>
          </button>
        </div>
        <div style={{ textAlign: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>{filtered.length} Listings</span>
        </div>
        <div style={{ flex: 1, display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
          <PortfolioFilter value={pflioFilter} counts={pflioCounts} onChange={setPflioFilter} />
        </div>
      </div>

      {/* Content */}
      {vm === 'map' ? (
        <div style={{ display: 'flex', gap: 16, height: 580, overflow: 'hidden' }}>
          <div style={{ flex: '0 0 50%', overflow: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8 }}>
            {filtered.map((l, i) => (
              <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderBottom: '1px solid #e5e7eb' }}>
                <ListingThumbHover listing={l} imgIndex={i} thumbStyle={{ width: 40, height: 30 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: TXTNAME, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: TXTSUB }}>${l.price.toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
          <MapView listings={filtered} />
        </div>
      ) : (
        <div className="tbl-scroll" style={{ flex: 1, minHeight: 0, scrollbarGutter: 'stable' }}>
          <div style={{ paddingRight: 18 }}>
            <FullListingsTable listings={pgItems} sel={sel} onToggleSel={togSel}
              onSelectAll={() => { const all = pgItems.every((l) => sel.has(l.id)); setSel(all ? new Set() : new Set([...sel, ...pgItems.map((l) => l.id)])); }}
              effPflioFn={effPflio} onPflioChange={handlePflioChange}
              onOpenDetail={(l, i) => { setSelListing(l); setSelListingIdx(i); }} contact={contact}
              onQuickAction={onQuickAction} onMessage={messageListing} onViewPublic={openListingPublic} unreadSet={unreadListingSet}
              sortKey={sk} sortDir={sd} onSort={togSort} />
            {totalPgs > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '12px 16px' }}>
                <button className="pbtn" disabled={page === 1} onClick={() => setPage((p) => p - 1)}><Ic name="ChevronLeft" size={12} /></button>
                {Array.from({ length: totalPgs }, (_, i) => i + 1).map((p) => (
                  <button key={p} className={'pbtn' + (p === page ? ' on' : '')} onClick={() => setPage(p)}>{p}</button>
                ))}
                <button className="pbtn" disabled={page === totalPgs} onClick={() => setPage((p) => p + 1)}><Ic name="ChevronRight" size={12} /></button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Overlays */}
      {selListing && (
        <ListingDetailOverlay listing={selListing} imgIdx={selListingIdx} onClose={() => setSelListing(null)}
          contact={contact} onLogActivity={onLogActivity} selected={sel.has(selListing.id)}
          onToggleSelect={() => setSel((p) => { const n = new Set(p); n.has(selListing.id) ? n.delete(selListing.id) : n.add(selListing.id); return n; })} />
      )}
      {suggestOpen && (
        <SuggestListingsPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setSuggestOpen(false)} />
      )}
      {emailOpen && (
        <EmailMarketingPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setEmailOpen(false)} />
      )}
      {printOpen && (
        <PrintMarketingPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setPrintOpen(false)} />
      )}
      {tourOpen && (
        <TourPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setTourOpen(false)} onLogActivity={onLogActivity}
          apiByListingId={apiByListingId} portfolioAccount={portfolioAccount}
          setPflioMap={setPflioMap} reloadListings={reloadListings}
          persistPflioChange={persistPflioChange}
          onSaved={() => { clearSel(); setTourOpen(false); }} />
      )}
      {selectedCount > 0 && (
        <ListingsBulkBar count={selectedCount} onClear={() => { clearSel(); setSuggestOpen(false); setEmailOpen(false); setPrintOpen(false); setTourOpen(false); }}
          onAction={(key) => { setSuggestOpen(key === 'suggest'); setEmailOpen(key === 'email'); setPrintOpen(key === 'print'); setTourOpen(key === 'tour'); }} />
      )}
      {chat && !chatMin && (
        <ListingChatPanel listing={chat.listing} contact={contact} account={portfolioAccount}
          onClose={() => setChat(null)} onMinimize={() => setChatMin(true)} />
      )}
      {chat && chatMin && (
        <ChatBubble contact={contact} listing={chat.listing}
          onExpand={() => setChatMin(false)} onClose={() => setChat(null)} />
      )}
    </div>
  );
}
