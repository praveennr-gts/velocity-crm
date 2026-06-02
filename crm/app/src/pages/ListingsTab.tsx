// ListingsTab + PortfolioTab — TypeScript port of crm/js/listings.jsx
// Preserves all features: filters, list/map toggle, Leaflet map,
// saved searches (Portfolio API), PflioCell, tour pane, bulk actions,
// listing detail overlay, pagination, multi-select.

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Ic } from '../components/Ic';
import { TXT, TXTSUB, TXTNAME } from '../lib/constants';
import { fmtD } from '../lib/helpers';
import {
  vPortfolioApi,
  type PortfolioAccount,
  type PortfolioMember,
  type SavedListing,
  type SavedSearch,
} from '../api/client';
import {
  LISTING_DATA, LD_PP, LISTING_IMGS, LISTING_IMGS_LG,
  PFLIO_CFG, PFLIO_OPTIONS, LST_STAT_CLR,
  type Listing,
} from '../lib/listingData';
import type { ActivityRow } from '../components/dashboard/ScheduleSection';
import type { ContactRow } from '../components/dashboard/ScheduleSection';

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
// Matches a CRM contact (by email) to a Portfolio account.
export function useContactPortfolioAccount(contact: ContactRow | null) {
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState<string | null>(null);
  const [account, setAccount] = useState<PortfolioAccount | null>(null);
  const [bumpN, setBumpN] = useState(0);
  const refresh = () => setBumpN((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null); setAccount(null);
      try {
        const email = (contact?.email || '').trim().toLowerCase();
        if (!email) { setLoading(false); return; }
        const res = await vPortfolioApi.listAccountsForAgent() as { data?: PortfolioAccount[] };
        if (cancelled) return;
        for (const acct of (res.data || [])) {
          const members = await vPortfolioApi.getAccountMembers(acct.id) as { data?: PortfolioMember[] };
          if (cancelled) return;
          if ((members.data || []).some((m: PortfolioMember) =>
            (m.email || '').trim().toLowerCase() === email)) {
            setAccount(acct);
            break;
          }
        }
      } catch (e) {
        if (!cancelled) setError((e as Error)?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [contact?.email, bumpN]);

  return { loading, error, account, refresh };
}

// ── useContactSavedListings ───────────────────────────────────────────────
export function useContactSavedListings(contact: ContactRow | null) {
  const acct = useContactPortfolioAccount(contact);
  const [savedListings, setSavedListings] = useState<SavedListing[]>([]);
  const [bumpN, setBumpN] = useState(0);
  const reloadListings = () => setBumpN((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    if (!acct.account) { setSavedListings([]); return; }
    (async () => {
      try {
        const r = await vPortfolioApi.listSavedListings(acct.account!.id) as { data?: SavedListing[] };
        if (!cancelled) setSavedListings(r.data || []);
      } catch (e) {
        if (!cancelled) console.warn('[useContactSavedListings]', (e as Error)?.message);
      }
    })();
    return () => { cancelled = true; };
  }, [acct.account?.id, bumpN]);

  const byListingId = useMemo(() => {
    const m: Record<string, SavedListing> = {};
    for (const r of savedListings) m[r.listingId] = r;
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
  apiByListingId: Record<string, SavedListing>;
  portfolioAccount: PortfolioAccount | null;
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
      await vPortfolioApi.post('/saved-listings', {
        accountId: portfolioAccount.id,
        listingId: listing.id,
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
function PflioCell({ value, onUpdate }: { value: string; onUpdate: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const allOpts = [...PFLIO_OPTIONS, 'None'];
  const cfg = value ? (PFLIO_CFG[value] || { c: '#94a3b8' }) : null;
  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
      onClick={() => setOpen(!open)}>
      {cfg
        ? <div style={{ width: 12, height: 12, borderRadius: 3, background: cfg.c, flexShrink: 0 }} />
        : <div style={{ width: 12, height: 12, border: '1.5px solid #d1d5db', borderRadius: 3, background: '#fff', flexShrink: 0 }} />}
      <span style={{ fontSize: 12, color: TXT }}>{value || '—'}</span>
      <Ic name="ChevronDown" size={10} style={{ color: '#94a3b8' }} />
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, zIndex: 200,
          background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8,
          boxShadow: '0 8px 24px rgba(0,0,0,.14)', minWidth: 140, overflow: 'hidden',
        }}>
          {allOpts.filter((s) => (s === 'None' ? !!value : value !== s)).map((s) => {
            const isNone = s === 'None';
            const c = isNone ? null : (PFLIO_CFG[s] || { c: '#94a3b8' }).c;
            return (
              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', cursor: 'pointer', fontSize: 12, color: TXT }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
                onClick={(e) => { e.stopPropagation(); onUpdate(isNone ? '' : s); setOpen(false); }}>
                {c ? <div style={{ width: 10, height: 10, borderRadius: 3, background: c, flexShrink: 0 }} /> : null}
                <span style={{ color: isNone ? TXTSUB : TXT }}>{s}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── ListingThumbHover ─────────────────────────────────────────────────────
function ListingThumbHover({ listing, imgIndex, thumbStyle }: {
  listing: Listing; imgIndex: number; thumbStyle?: React.CSSProperties;
}) {
  const [hover, setHover] = useState(false);
  const imgSrc = LISTING_IMGS[imgIndex % LISTING_IMGS.length];
  return (
    <div style={{ position: 'relative', display: 'inline-block' }}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div style={{ width: 56, height: 40, borderRadius: 4, overflow: 'hidden', background: '#e2e8f0', ...thumbStyle }}>
        <img src={imgSrc} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
      {hover && (
        <div style={{
          position: 'fixed', zIndex: 500,
          background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8,
          boxShadow: '0 12px 32px rgba(0,0,0,.18)', padding: 10, width: 220,
          pointerEvents: 'none',
        }}>
          <img src={LISTING_IMGS_LG[imgIndex % LISTING_IMGS_LG.length]} alt=""
            style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 4, display: 'block' }} />
          <div style={{ marginTop: 8, fontSize: 12, fontWeight: 600, color: TXTNAME }}>{listing.addr}</div>
          <div style={{ fontSize: 11, color: TXTSUB }}>{listing.city}</div>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#0f1f75', marginTop: 4 }}>
            ${listing.price.toLocaleString()}
          </div>
          <div style={{ fontSize: 11, color: TXTSUB }}>
            {listing.beds}bd · {listing.baths}ba · {listing.sqft.toLocaleString()} sqft
          </div>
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
          color: hasValue ? '#5a52e0' : '#94a3b8', fontWeight: hasValue ? 600 : 400,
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
                  <div style={{ width: 13, height: 13, border: '1px solid ' + (active ? '#5a52e0' : '#d1d5db'), borderRadius: 3, background: active ? '#5a52e0' : '#fff', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {active && <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"><polyline points="20 6 9 17 4 12" /></svg>}
                  </div>
                )}
                <span style={{ color: active ? '#5a52e0' : TXT, fontWeight: active ? 600 : 400 }}>{o}</span>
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
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', cursor: 'pointer', fontSize: 12, color: TXT, userSelect: 'none' }}
        onClick={() => setOpen(!open)}>
        {value ? <div style={{ width: 10, height: 10, borderRadius: 3, background: (PFLIO_CFG[value] || { c: '#94a3b8' }).c }} /> : null}
        <span>{value || 'Filter by Status'} {value ? `(${counts[value] || 0})` : `(${total})`}</span>
        <Ic name="ChevronDown" size={12} style={{ color: '#94a3b8' }} />
      </div>
      {open && (
        <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 200, marginTop: 4, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.12)', minWidth: 180, overflow: 'hidden' }}>
          <div
            style={{ padding: '10px 14px', fontSize: 12, color: TXTSUB, cursor: 'pointer', borderBottom: '1px solid #e8eaef', background: !value ? '#f4f6ff' : '#fff' }}
            onMouseEnter={(e) => { if (value) e.currentTarget.style.background = '#f9fafb'; }}
            onMouseLeave={(e) => { if (value) e.currentTarget.style.background = '#fff'; }}
            onClick={() => { onChange(''); setOpen(false); }}>
            All ({total})
          </div>
          {PFLIO_OPTIONS.map((k) => (
            <div key={k}
              style={{ padding: '10px 14px', fontSize: 12, color: TXT, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, background: value === k ? '#f4f6ff' : '#fff' }}
              onMouseEnter={(e) => { if (value !== k) e.currentTarget.style.background = '#f9fafb'; }}
              onMouseLeave={(e) => { if (value !== k) e.currentTarget.style.background = '#fff'; }}
              onClick={() => { onChange(k); setOpen(false); }}>
              <div style={{ width: 10, height: 10, borderRadius: 3, background: (PFLIO_CFG[k] || { c: '#94a3b8' }).c }} />
              {k} ({counts[k] || 0})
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
  searches: SavedSearch[]; onApply: (s: SavedSearch) => void;
  onDelete: (s: SavedSearch) => void;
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
        style={{ display: 'flex', alignItems: 'center', gap: 6, height: 30, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', cursor: 'pointer', fontSize: 12, color: value ? '#5a52e0' : TXTSUB, userSelect: 'none' }}
        onClick={() => setOpen(!open)}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill={value ? '#5a52e0' : 'none'} stroke={value ? '#5a52e0' : '#94a3b8'} strokeWidth="2" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
        {value || 'Saved Searches'}
        <Ic name="ChevronDown" size={11} style={{ color: '#94a3b8' }} />
      </div>
      {open && (
        <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 200, marginTop: 4, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.12)', minWidth: 240, overflow: 'hidden' }}>
          {searches.length === 0 ? (
            <div style={{ padding: '12px 14px', fontSize: 12, color: TXTSUB }}>No saved searches</div>
          ) : searches.map((s) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ flex: 1, fontSize: 12, color: TXT, cursor: 'pointer', fontWeight: value === s.name ? 600 : 400 }}
                onClick={() => { onChange(s.name); onApply(s); setOpen(false); }}>
                {s.name}
              </span>
              <span style={{ fontSize: 11, color: '#5a52e0', cursor: 'pointer' }}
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
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!account) return;
    try {
      const r = await vPortfolioApi.listSavedSearches(account.id) as { data?: SavedSearch[] };
      setSearches(r.data || []);
    } catch (e) { console.warn('[LiveSavedSearchesPanel]', (e as Error)?.message); }
  }, [account?.id]);

  useEffect(() => { if (!account) { setSearches([]); return; } void reload(); },
    [account?.id, reload, refreshKey]);

  const applySearch = (s: SavedSearch) => {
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
      await vPortfolioApi.createSavedSearch(account.id, name.trim(),
        { price: priceF, beds: bedsF, baths: bathsF, sqft: sqftF, types: typeF }, 'off');
      await reload();
    } catch (e) { window.alert('Save failed: ' + ((e as Error)?.message || e)); }
    finally { setBusy(false); }
  };

  const deleteSearch = async (s: SavedSearch) => {
    if (!window.confirm(`Delete saved search "${s.name}"?`)) return;
    setBusy(true);
    try { await vPortfolioApi.deleteSavedSearch(s.id); await reload(); }
    catch (e) { window.alert('Delete failed: ' + ((e as Error)?.message || e)); }
    finally { setBusy(false); }
  };

  const containerS: React.CSSProperties = { background: '#fef9e7', border: '1px solid #F4BD58', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#475569' };
  const titleS: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: '#5a52e0', letterSpacing: .5, textTransform: 'uppercase', marginRight: 8 };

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
            <span style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
            <span style={{ color: '#5a52e0', cursor: 'pointer' }} onClick={() => !busy && applySearch(s)}>Apply</span>
            <span style={{ color: '#94a3b8', cursor: 'pointer' }} onClick={() => !busy && deleteSearch(s)}>×</span>
          </span>
        ))}
        <span style={{ flex: 1 }} />
        <span style={{ padding: '4px 10px', background: '#5a52e0', color: '#fff', borderRadius: 14, fontSize: 11, fontWeight: 600, cursor: 'pointer', opacity: busy ? .6 : 1 }} onClick={() => !busy && saveCurrent()}>+ Save Current</span>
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
  const statusCounts = savedListings.reduce((m: Record<string, number>, l) => { m[l.status] = (m[l.status] || 0) + 1; return m; }, {});
  const containerS: React.CSSProperties = { background: '#fef9e7', border: '1px solid #F4BD58', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#475569' };
  const titleS: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: '#5a52e0', letterSpacing: .5, textTransform: 'uppercase', marginRight: 8 };
  const pillS: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', background: '#fff', border: '1px solid #d5d9e2', borderRadius: 10, fontSize: 11, fontWeight: 600, color: '#475569', marginRight: 4, marginBottom: 4 };

  if (loading) return <div style={containerS}><span style={titleS}>Live Portfolio</span><span style={{ color: '#94a3b8' }}>Loading…</span></div>;
  if (error) return <div style={{ ...containerS, background: '#fef2f2', borderColor: '#fca5a5' }}><span style={titleS}>Live Portfolio</span><span style={{ color: '#b91c1c' }}>{error}</span> <span style={{ cursor: 'pointer', textDecoration: 'underline', marginLeft: 8 }} onClick={refresh}>retry</span></div>;
  if (!account) return (
    <div style={containerS}>
      <span style={titleS}>Live Portfolio</span>
      <span>{contact?.email ? <>No Portfolio account found for <b>{contact.email}</b>. They haven&apos;t registered on a Portfolio website yet.</> : <>No email — Portfolio accounts are matched by email.</>}</span>
      <span style={{ cursor: 'pointer', textDecoration: 'underline', marginLeft: 8, color: '#5a52e0' }} onClick={refresh}>refresh</span>
    </div>
  );
  return (
    <div style={containerS}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <span style={titleS}>Live Portfolio</span>
        <span style={pillS}>🏠 {savedListings.length} saved listing{savedListings.length === 1 ? '' : 's'}</span>
        {Object.entries(statusCounts).map(([s, c]) => <span key={s} style={{ ...pillS, background: '#f5f3ff' }}>{s}: {c}</span>)}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 10, color: '#94a3b8' }}>account {account.id.slice(0, 8)}…</span>
        <span style={{ cursor: 'pointer', textDecoration: 'underline', marginLeft: 8, color: '#5a52e0', fontSize: 11 }} onClick={refresh}>refresh</span>
      </div>
    </div>
  );
}

// ── ListingDetailOverlay ──────────────────────────────────────────────────
function ListingDetailOverlay({ listing, imgIdx, onClose, contact, selected, onToggleSelect }: {
  listing: Listing; imgIdx: number; onClose: () => void;
  contact: ContactRow; selected: boolean; onToggleSelect: () => void;
}) {
  const lg = LISTING_IMGS_LG[imgIdx % LISTING_IMGS_LG.length];
  const ppsf = Math.round(listing.price / Math.max(1, listing.sqft));
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
      onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 680, maxHeight: '90vh', overflow: 'auto', boxShadow: '0 24px 60px rgba(0,0,0,.3)' }}
        onClick={(e) => e.stopPropagation()}>
        <div style={{ position: 'relative' }}>
          <img src={lg} alt="" style={{ width: '100%', height: 280, objectFit: 'cover', borderRadius: '12px 12px 0 0', display: 'block' }} />
          <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 8 }}>
            <button
              style={{ width: 32, height: 32, borderRadius: 6, border: '1px solid rgba(255,255,255,.3)', background: 'rgba(0,0,0,.5)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onClick={onToggleSelect}>
              {selected ? '✓' : '+'}
            </button>
            <button
              style={{ width: 32, height: 32, borderRadius: 6, border: 'none', background: 'rgba(0,0,0,.5)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onClick={onClose}>
              <Ic name="X" size={14} />
            </button>
          </div>
          {listing.status && (
            <div style={{ position: 'absolute', bottom: 12, left: 12, padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 700, background: LST_STAT_CLR[listing.status] || '#94a3b8', color: '#fff' }}>
              {listing.status}
            </div>
          )}
        </div>
        <div style={{ padding: '20px 24px' }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: TXTNAME }}>{listing.addr}</div>
          <div style={{ fontSize: 13, color: TXTSUB, marginTop: 2 }}>{listing.city}</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#0f1f75', marginTop: 8 }}>${listing.price.toLocaleString()}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 16 }}>
            {[
              [listing.beds, 'Beds'], [listing.baths, 'Baths'],
              [listing.sqft.toLocaleString(), 'Sq Ft'], ['$' + ppsf.toLocaleString(), '$/Sq Ft'],
            ].map(([v, lbl]) => (
              <div key={lbl} style={{ padding: '10px 12px', background: '#f1f5f9', borderRadius: 6, textAlign: 'center' }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: TXTNAME }}>{v}</div>
                <div style={{ fontSize: 10, color: TXTSUB, textTransform: 'uppercase', letterSpacing: '.05em' }}>{lbl}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: '#f1f5f9', color: TXTSUB }}>{listing.type}</div>
          </div>
        </div>
      </div>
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
        <div style={{ background: '#5a52e0', padding: '0 18px', height: 52, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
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

// ── TourPane ─────────────────────────────────────────────────────────────
// Plans a multi-stop showing tour. Saves a Tour activity + bumps pflio to "Go Tour".
function TourPane({
  contact, selectedListings, onRemove, onAdd, onClose,
  onLogActivity, apiByListingId, portfolioAccount, setPflioMap, reloadListings, onSaved,
}: {
  contact: ContactRow; selectedListings: Listing[];
  onRemove: (id: string) => void; onAdd: (id: string) => void;
  onClose: () => void; onLogActivity?: (rec: ActivityRow & { cid: string }) => void;
  apiByListingId: Record<string, SavedListing>; portfolioAccount: PortfolioAccount | null;
  setPflioMap: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  reloadListings: () => void; onSaved?: () => void;
}) {
  const today = new Date(); const p = (n: number) => String(n).padStart(2, '0');
  const todayStr = today.getFullYear() + '-' + p(today.getMonth() + 1) + '-' + p(today.getDate());
  const [tourDate, setTourDate] = useState(todayStr);
  const [tourTime, setTourTime] = useState('10:00');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.Marker[]>([]);

  // Map init
  useEffect(() => {
    const t = setTimeout(() => {
      if (!mapDivRef.current) return;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      const map = L.map(mapDivRef.current, { zoomControl: false }).setView([40.7128, -73.9352], 11);
      L.control.zoom({ position: 'bottomleft' }).addTo(map);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a>',
      }).addTo(map);
      mapRef.current = map;
    }, 80);
    return () => { clearTimeout(t); if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } };
  }, []);

  // Update markers on itinerary change
  useEffect(() => {
    if (!mapRef.current) return;
    markersRef.current.forEach((m) => m.remove()); markersRef.current = [];
    const bounds = L.latLngBounds([]);
    selectedListings.forEach((l, i) => {
      const lat = 40.7128 + Math.sin(i * 2.37 + 0.5) * 0.11;
      const lng = -73.9352 + Math.cos(i * 1.89 + 1.2) * 0.16;
      const letter = i < 26 ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] : String(i + 1);
      const icon = L.divIcon({
        className: '',
        html: `<div style="background:#5a52e0;color:#fff;border-radius:4px 4px 4px 0;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;box-shadow:0 2px 8px rgba(0,0,0,.3)">${letter}</div>`,
        iconSize: [28, 28], iconAnchor: [14, 14],
      });
      const m = L.marker([lat, lng], { icon }).bindPopup(`<b>${l.addr}</b><br/>$${l.price.toLocaleString()}`).addTo(mapRef.current!);
      markersRef.current.push(m);
      bounds.extend([lat, lng]);
    });
    if (selectedListings.length >= 2) mapRef.current.fitBounds(bounds, { padding: [40, 40] });
  }, [selectedListings]);

  const suggestions = useMemo(() => {
    const nq = q.trim().toLowerCase(); if (!nq) return [];
    return LISTING_DATA.filter((l) => !selectedListings.some((s) => s.id === l.id) && (l.addr + ' ' + l.city).toLowerCase().includes(nq)).slice(0, 6);
  }, [q, selectedListings]);

  const handleSave = async () => {
    if (saving) return;
    if (!selectedListings.length) { window.alert('Add at least one listing.'); return; }
    setSaving(true);
    try {
      const listingStr = selectedListings.map((l, i) => (i < 26 ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] : String(i + 1)) + '. ' + l.addr).join('; ');
      const rec: ActivityRow & { cid: string } = {
        id: String(Date.now()) + Math.random().toString(36).slice(2, 6),
        cid: contact.id, n: '', d: tourDate, dt: tourDate + 'T' + tourTime + ':00',
        t: 'Tour', sub: 'Scheduled', status: 'planned', l: listingStr,
        subject: `Tour — ${selectedListings.length} propert${selectedListings.length === 1 ? 'y' : 'ies'} · ${tourDate}`,
        m: notes,
      };
      if (onLogActivity) onLogActivity(rec);
      for (const l of selectedListings) {
        const apiRow = apiByListingId[l.id];
        const cur = apiRow?.status ? String(apiRow.status) : '';
        if (/toured|contracted/i.test(cur)) continue;
        await persistPflioChange({ listing: l, uiStatus: 'Go Tour', apiByListingId, portfolioAccount, setPflioMap, reloadListings, where: 'TourPane' });
      }
      if (onSaved) onSaved();
      onClose();
    } catch (e) { window.alert('Save failed: ' + ((e as Error)?.message || e)); }
    finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', left: 0, right: 0, top: 0, bottom: 74, zIndex: 2000, display: 'flex', pointerEvents: 'none' }}>
      <div style={{ width: 'min(1100px,100vw)', height: '100%', background: '#f4f6fb', boxShadow: '18px 0 48px rgba(15,23,32,.2)', display: 'flex', pointerEvents: 'auto' }}>
        {/* Left rail */}
        <div style={{ width: 400, display: 'flex', flexDirection: 'column', borderRight: '1px solid #d5d9e2', background: '#fff' }}>
          <div style={{ background: '#5a52e0', padding: '0 18px', height: 52, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <Ic name="Compass" size={14} style={{ color: '#fff' }} />
            <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', textTransform: 'uppercase', letterSpacing: '.3px' }}>Plan Tour</span>
            <span style={{ flex: 1 }} />
            <div style={{ cursor: 'pointer', color: 'rgba(255,255,255,.8)' }} onClick={onClose}><Ic name="X" size={15} /></div>
          </div>
          <div style={{ padding: '16px 20px', flex: 1, overflow: 'auto', paddingBottom: 80 }}>
            <div style={{ fontSize: 12, color: TXTSUB, marginBottom: 12 }}>Buyer: <b style={{ color: TXTNAME }}>{contact.name}</b></div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input type="date" value={tourDate} onChange={(e) => setTourDate(e.target.value)}
                style={{ flex: 1, height: 32, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontSize: 12, outline: 'none' }} />
              <input type="time" value={tourTime} onChange={(e) => setTourTime(e.target.value)}
                style={{ width: 110, height: 32, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontSize: 12, outline: 'none' }} />
            </div>
            {/* Add listing search */}
            <div style={{ position: 'relative', marginBottom: 8 }}>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add listing by address"
                style={{ width: '100%', height: 32, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontSize: 12, outline: 'none', boxSizing: 'border-box' }} />
              {suggestions.length > 0 && (
                <div style={{ position: 'absolute', left: 0, right: 0, top: 36, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.12)', zIndex: 2, overflow: 'hidden' }}>
                  {suggestions.map((l) => (
                    <div key={l.id} style={{ padding: '8px 12px', fontSize: 12, cursor: 'pointer' }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
                      onClick={() => { onAdd(l.id); setQ(''); }}>
                      <div style={{ fontWeight: 600, color: TXTNAME }}>{l.addr}</div>
                      <div style={{ fontSize: 11, color: TXTSUB }}>{l.city}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Stops */}
            {selectedListings.map((l, i) => {
              const letter = i < 26 ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i] : String(i + 1);
              return (
                <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: '1px solid #e5e7eb' }}>
                  <div style={{ width: 22, height: 22, borderRadius: '4px 4px 4px 0', background: '#5a52e0', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{letter}</div>
                  <img src={LISTING_IMGS[i % LISTING_IMGS.length]} alt="" style={{ width: 48, height: 34, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: TXTNAME, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.addr}</div>
                    <div style={{ fontSize: 11, color: TXTSUB }}>${l.price.toLocaleString()}</div>
                  </div>
                  <div style={{ cursor: 'pointer', color: TXTSUB }} onClick={() => onRemove(l.id)}><Ic name="X" size={12} /></div>
                </div>
              );
            })}
            {selectedListings.length === 0 && <div style={{ fontSize: 12, color: TXTSUB, padding: '12px 0' }}>Select listings to add stops.</div>}
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (meeting point, parking, etc.)"
              style={{ width: '100%', minHeight: 64, marginTop: 12, padding: '8px 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontFamily: "'Open Sans',sans-serif", fontSize: 12, resize: 'vertical', outline: 'none', boxSizing: 'border-box' }} />
          </div>
          {/* Footer */}
          <div style={{ position: 'absolute', bottom: 0, left: 0, width: 400, boxSizing: 'border-box', height: 64, background: '#fff', borderTop: '1px solid #d5d9e2', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, padding: '0 18px' }}>
            <button onClick={onClose} style={{ height: 34, padding: '0 14px', border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', color: TXTSUB, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
            <button onClick={handleSave} disabled={saving || !selectedListings.length}
              style={{ height: 34, padding: '0 16px', borderRadius: 6, border: 'none', background: saving || !selectedListings.length ? '#cbd5e1' : '#5a52e0', color: '#fff', fontSize: 12, fontWeight: 700, cursor: saving || !selectedListings.length ? 'not-allowed' : 'pointer' }}>
              {saving ? 'Saving…' : 'Save Tour'}
            </button>
          </div>
        </div>
        {/* Right: map */}
        <div style={{ flex: 1, position: 'relative' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, padding: '12px 16px', background: 'rgba(0,0,0,.7)', zIndex: 10 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#fff', textTransform: 'uppercase', letterSpacing: '.3px' }}>Route Preview — {selectedListings.length} stop{selectedListings.length !== 1 ? 's' : ''}</span>
          </div>
          <div ref={mapDivRef} style={{ position: 'absolute', inset: 0 }} />
        </div>
      </div>
    </div>
  );
}

// ── ListingsBulkBar ───────────────────────────────────────────────────────
function ListingsBulkBar({ count, onClear, onAction }: {
  count: number; onClear: () => void; onAction: (key: string) => void;
}) {
  return (
    <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: 64, background: '#1a2029', borderTop: '1px solid #354560', display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px', zIndex: 100 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>{count} selected</span>
      <span style={{ flex: 1 }} />
      {[
        ['suggest', 'Lightbulb', 'Suggest'],
        ['email', 'Mail', 'Email'],
        ['print', 'Print', 'Print'],
        ['tour', 'Compass', 'Tour'],
      ].map(([key, icon, label]) => (
        <button key={key} onClick={() => onAction(key)}
          style={{ height: 34, padding: '0 14px', border: '1px solid rgba(255,255,255,.2)', borderRadius: 6, background: 'transparent', color: 'rgba(255,255,255,.85)', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Ic name={icon} size={13} />
          {label}
        </button>
      ))}
      <button onClick={onClear} style={{ height: 34, padding: '0 14px', border: 'none', borderRadius: 6, background: 'transparent', color: 'rgba(255,255,255,.5)', fontSize: 12, cursor: 'pointer' }}>Clear</button>
    </div>
  );
}

// ── Save Search Modal ─────────────────────────────────────────────────────
function SaveSearchModal({
  account, filters, onSaved, onClose,
}: {
  account: PortfolioAccount | null;
  filters: { priceF: string; bedsF: string; bathsF: string; sqftF: string; typeF: string[] };
  onSaved: () => void; onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [alert, setAlert] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!title.trim() || !account) return;
    setBusy(true);
    try {
      await vPortfolioApi.createSavedSearch(account.id, title.trim(),
        { price: filters.priceF, beds: filters.bedsF, baths: filters.bathsF, sqft: filters.sqftF, types: filters.typeF },
        alert ? 'daily' : 'off');
      onSaved(); onClose();
    } catch (e) { window.alert('Save failed: ' + ((e as Error)?.message || e)); }
    finally { setBusy(false); }
  };
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 400, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: '#5a52e0', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 8 }}>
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
            <div style={{ width: 16, height: 16, borderRadius: 3, border: '1px solid ' + (alert ? '#5a52e0' : '#d1d5db'), background: alert ? '#5a52e0' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {alert && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"><polyline points="20 6 9 17 4 12" /></svg>}
            </div>
            <span>Activate Email Alert</span>
          </div>
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', padding: '0 20px', height: 58, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button disabled={!title.trim() || busy || !account} onClick={save}
            style={{ height: 32, padding: '0 20px', borderRadius: 6, border: '1px solid #d5d9e2', background: '#fff', fontSize: 11, fontWeight: 600, color: !title.trim() || busy || !account ? '#cbd5e1' : '#5a52e0', cursor: !title.trim() || busy || !account ? 'not-allowed' : 'pointer', textTransform: 'uppercase', letterSpacing: '.04em' }}>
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
  contact, isLastRow,
}: {
  listing: Listing; index: number; isLast: boolean; isSel: boolean;
  onToggleSel: () => void; effPflio: string; onPflioChange: (v: string) => void;
  onOpenDetail: () => void; contact: ContactRow; isLastRow: boolean;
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
  const statusColor = LST_STAT_CLR[listing.status] || '#94a3b8';
  void isLast; // used by parent for last-item logic
  void contact;
  return (
    <tr className={'trow' + (index % 2 ? ' trow-even' : '')}>
      <td style={{ ...ltdBase, padding: '12px 0', textAlign: 'center', ...fst }}>
        <div className={'tbl-chk' + (isSel ? ' checked' : '')} onClick={onToggleSel}>
          {isSel ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
            : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
        </div>
      </td>
      <td style={{ ...ltdBase, padding: '12px 8px', ...mid }}>
        <ListingThumbHover listing={listing} imgIndex={index} />
      </td>
      <td style={{ ...ltdBase, overflow: 'hidden', padding: '12px 8px', ...mid }}>
        <div onClick={onOpenDetail} style={{ fontWeight: 600, color: TXTNAME, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{listing.addr}</div>
        <div style={{ fontSize: 11, color: TXTSUB }}>{listing.city}</div>
      </td>
      <td style={{ ...ltdBase, ...mid, fontWeight: 600, color: TXT, fontSize: 12, whiteSpace: 'nowrap', textAlign: 'right' }}>${listing.price.toLocaleString()}</td>
      <td style={{ ...ltdBase, ...mid, fontSize: 12, textAlign: 'center' }}>{listing.beds}</td>
      <td style={{ ...ltdBase, ...mid, fontSize: 12, textAlign: 'center' }}>{listing.baths}</td>
      <td style={{ ...ltdBase, ...mid, fontSize: 12, textAlign: 'center' }}>{listing.sqft.toLocaleString()}</td>
      <td style={{ ...ltdBase, ...mid, fontSize: 12, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{listing.type}</td>
      <td style={{ ...ltdBase, ...mid, textAlign: 'center' }}>
        <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: statusColor + '20', color: statusColor }}>{listing.status}</span>
      </td>
      <td style={{ ...ltdBase, ...mid, overflow: 'visible' }}>
        <PflioCell value={effPflio} onUpdate={onPflioChange} />
      </td>
      <td style={{ ...ltdBase, ...mid, fontSize: 11, color: TXTSUB, whiteSpace: 'nowrap' }}>
        {listing.laDt ? <span>{listing.laDt} {listing.laAct}</span> : null}
      </td>
      <td style={{ ...ltdBase, padding: '10px 14px', ...lst }}>
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
          <div className="aicon" title="View" onClick={onOpenDetail}><Ic name="Eye" size={11} /></div>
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
        const icon = L.divIcon({ className: '', html: `<div style="background:var(--primary,#5a52e0);color:#fff;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;border:2px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.28);cursor:pointer">${price}</div>`, iconSize: [36, 36], iconAnchor: [18, 18] });
        L.marker([lat, lng], { icon }).bindPopup(`<b style="font-size:12px">${l.addr}</b><br/><span style="color:#5a52e0;font-weight:600">$${l.price.toLocaleString()}</span><br/><small>${l.beds}bd · ${l.baths}ba · ${l.sqft.toLocaleString()} sqft</small>`).addTo(map);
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
function FullListingsTable({ listings, sel, onToggleSel, onSelectAll, effPflioFn, onPflioChange, onOpenDetail, contact }: {
  listings: Listing[]; sel: Set<string>;
  onToggleSel: (id: string) => void; onSelectAll: () => void;
  effPflioFn: (l: Listing) => string; onPflioChange: (l: Listing, v: string) => void;
  onOpenDetail: (l: Listing, idx: number) => void; contact: ContactRow;
}) {
  const LBC = '#d5d9e2';
  const thBase: React.CSSProperties = { padding: '12px 16px', fontSize: 11, fontWeight: 600, color: TXTSUB, background: '#eef1f6', textAlign: 'left', whiteSpace: 'nowrap', letterSpacing: '.5px', textTransform: 'uppercase', position: 'sticky', top: 0, zIndex: 10, boxShadow: `inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}` };
  const all = listings.length > 0 && listings.every((l) => sel.has(l.id));
  return (
    <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', minWidth: 940 }}>
      <colgroup><col style={{ width: 40 }} /><col style={{ width: 64 }} /><col style={{ width: 220 }} /><col style={{ width: 110 }} /><col /><col /><col /><col /><col style={{ width: 90 }} /><col style={{ width: 110 }} /><col style={{ width: 110 }} /><col style={{ width: 90 }} /></colgroup>
      <thead><tr>
        <th style={{ ...thBase, padding: '12px 0', textAlign: 'center', cursor: 'pointer', borderRadius: '8px 0 0 0', boxShadow: `inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset 1px 0 0 ${LBC}` }} onClick={onSelectAll}>
          <div className={'tbl-chk' + (all ? ' checked' : '')}>{all ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg> : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}</div>
        </th>
        <th style={{ ...thBase, padding: '12px 8px' }} />
        <th style={{ ...thBase }}>Address</th>
        <th style={{ ...thBase, textAlign: 'right' }}>Price</th>
        <th style={{ ...thBase, textAlign: 'center' }}>Beds</th>
        <th style={{ ...thBase, textAlign: 'center' }}>Baths</th>
        <th style={{ ...thBase, textAlign: 'center' }}>Sq Ft</th>
        <th style={{ ...thBase, textAlign: 'center' }}>Type</th>
        <th style={{ ...thBase, textAlign: 'center' }}>Status</th>
        <th style={{ ...thBase }}>Portfolio</th>
        <th style={{ ...thBase }}>Last Action</th>
        <th style={{ ...thBase, borderRadius: '0 8px 0 0', boxShadow: `inset 0 1px 0 ${LBC}, inset 0 -1px 0 ${LBC}, inset -1px 0 0 ${LBC}` }} />
      </tr></thead>
      <tbody>
        {listings.map((l, i) => (
          <ListingRow key={l.id} listing={l} index={i} isLast={i === listings.length - 1} isLastRow={i === listings.length - 1}
            isSel={sel.has(l.id)} onToggleSel={() => onToggleSel(l.id)}
            effPflio={effPflioFn(l)} onPflioChange={(v) => onPflioChange(l, v)}
            onOpenDetail={() => onOpenDetail(l, i)} contact={contact} />
        ))}
      </tbody>
    </table>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// ListingsTab
// ══════════════════════════════════════════════════════════════════════════
export function ListingsTab({ contact, onLogActivity }: {
  contact: ContactRow;
  onLogActivity?: (rec: ActivityRow & { cid: string }) => void;
}) {
  const [vm, setVm] = useState<'list' | 'map'>('list');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [priceF, setPriceF] = useState('');
  const [bedsF, setBedsF] = useState('');
  const [bathsF, setBathsF] = useState('');
  const [sqftF, setSqftF] = useState('');
  const [typeF, setTypeF] = useState<string[]>([]);
  const [sType, setSType] = useState('All');
  const [selListing, setSelListing] = useState<Listing | null>(null);
  const [selListingIdx, setSelListingIdx] = useState(0);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savedSearchesVersion, setSavedSearchesVersion] = useState(0);
  const [pflioMap, setPflioMap] = useState<Record<string, string>>({});
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  const portfolioData = useContactSavedListings(contact);
  const { byListingId: apiByListingId, account: portfolioAccount, reloadListings } = portfolioData;
  const effPflio = (l: Listing) => {
    const apiRow = apiByListingId[l.id];
    if (apiRow) return fromApiStatus(apiRow.status);
    if (pflioMap[l.id] !== undefined) return pflioMap[l.id];
    return l.pflio;
  };
  const handlePflioChange = (listing: Listing, uiStatus: string) =>
    persistPflioChange({ listing, uiStatus, apiByListingId, portfolioAccount, setPflioMap, reloadListings, where: 'ListingsTab' });

  // Filter
  const filtered = useMemo(() => {
    return LISTING_DATA.filter((l) => {
      if (sType !== 'All' && l.type !== sType) return false;
      if (priceF) { const [min, max] = priceF.split('-').map((s) => parseInt(s.replace(/[^0-9]/g, ''), 10) || 0); if (min && l.price < min) return false; if (max && l.price > max) return false; }
      if (bedsF) { const n = parseInt(bedsF, 10); if (!isNaN(n) && l.beds < n) return false; }
      if (bathsF) { const n = parseInt(bathsF, 10); if (!isNaN(n) && l.baths < n) return false; }
      if (sqftF) { const [min, max] = sqftF.split('-').map((s) => parseInt(s.replace(/[^0-9]/g, ''), 10) || 0); if (min && l.sqft < min) return false; if (max && l.sqft > max) return false; }
      if (typeF.length > 0 && !typeF.includes(l.type)) return false;
      return true;
    });
  }, [sType, priceF, bedsF, bathsF, sqftF, typeF]);

  useEffect(() => setPage(1), [priceF, bedsF, bathsF, sqftF, typeF, sType]);

  const totalPgs = Math.max(1, Math.ceil(filtered.length / LD_PP));
  const pgItems = filtered.slice((page - 1) * LD_PP, page * LD_PP);
  const selectedListings = useMemo(() => LISTING_DATA.filter((l) => sel.has(l.id)), [sel]);
  const selectedCount = sel.size;
  const togSel = (id: string) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const clearSel = () => setSel(new Set());
  const addSel = (id: string) => setSel((p) => new Set([...p, id]));
  const onSelectAll = () => {
    const all = pgItems.every((l) => sel.has(l.id));
    setSel(all ? new Set() : new Set([...sel, ...pgItems.map((l) => l.id)]));
  };

  const PROPERTY_TYPES = ['Condominium', 'Single Family', 'Townhouse', 'Co-op'];
  const BEDS_OPTS = ['1+', '2+', '3+', '4+', '5+'];
  const BATHS_OPTS = ['1+', '2+', '3+', '4+'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, paddingBottom: selectedCount ? 74 : 0 }}>
      {/* Saved searches panel */}
      <LiveSavedSearchesPanel contact={contact} priceF={priceF} bedsF={bedsF} bathsF={bathsF} sqftF={sqftF} typeF={typeF}
        setPriceF={setPriceF} setBedsF={setBedsF} setBathsF={setBathsF} setSqftF={setSqftF} setTypeF={setTypeF}
        refreshKey={savedSearchesVersion} />

      {/* Filter toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
        <LstFilter label="Beds" value={bedsF} options={BEDS_OPTS} onChange={(v) => setBedsF(v as string)} />
        <LstFilter label="Baths" value={bathsF} options={BATHS_OPTS} onChange={(v) => setBathsF(v as string)} />
        <LstFilter label="Type" value={typeF} options={PROPERTY_TYPES} onChange={(v) => setTypeF(v as string[])} variant="multiSelect" />
        <LstFilter label="Status Type" value={sType === 'All' ? '' : sType} options={['All', ...PROPERTY_TYPES]} onChange={(v) => setSType((v as string) || 'All')} />
        <span style={{ flex: 1 }} />
        {/* View toggle */}
        <div style={{ display: 'flex', gap: 4 }}>
          <button className={'vbtn' + (vm === 'list' ? ' on' : '')} title="List" onClick={() => setVm('list')}><Ic name="List" size={13} /></button>
          <button className={'vbtn' + (vm === 'map' ? ' on' : '')} title="Map" onClick={() => setVm('map')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" /><line x1="8" y1="2" x2="8" y2="18" /><line x1="16" y1="6" x2="16" y2="22" /></svg>
          </button>
          <button className="vbtn" title="Save Search" onClick={() => setSaveOpen(true)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
          </button>
        </div>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>{filtered.length} Listings</span>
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
        <div className="tbl-scroll" style={{ flex: 1, minHeight: 0 }}>
          <div style={{ paddingRight: 4 }}>
            <FullListingsTable listings={pgItems} sel={sel} onToggleSel={togSel} onSelectAll={onSelectAll}
              effPflioFn={effPflio} onPflioChange={handlePflioChange}
              onOpenDetail={(l, i) => { setSelListing(l); setSelListingIdx(i); }} contact={contact} />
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
          contact={contact} selected={sel.has(selListing.id)}
          onToggleSelect={() => setSel((p) => { const n = new Set(p); n.has(selListing.id) ? n.delete(selListing.id) : n.add(selListing.id); return n; })} />
      )}
      {saveOpen && (
        <SaveSearchModal account={portfolioAccount} filters={{ priceF, bedsF, bathsF, sqftF, typeF }}
          onSaved={() => setSavedSearchesVersion((v) => v + 1)} onClose={() => setSaveOpen(false)} />
      )}
      {suggestOpen && (
        <BulkPaneShell title="Suggest Listings" icon="Lightbulb" contact={contact}
          selectedListings={selectedListings} onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onClose={() => setSuggestOpen(false)}>
          <div style={{ padding: '16px 0', fontSize: 13, color: TXTSUB }}>
            AI-powered listing suggestions based on buyer criteria — available in the full app.
          </div>
        </BulkPaneShell>
      )}
      {emailOpen && (
        <BulkPaneShell title="Email Marketing" icon="Mail" contact={contact}
          selectedListings={selectedListings} onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onClose={() => setEmailOpen(false)}>
          <div style={{ padding: '16px 0', fontSize: 13, color: TXTSUB }}>
            Email template builder with selected listings — available in the full app.
          </div>
        </BulkPaneShell>
      )}
      {printOpen && (
        <BulkPaneShell title="Print Marketing" icon="Print" contact={contact}
          selectedListings={selectedListings} onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onClose={() => setPrintOpen(false)}>
          <div style={{ padding: '16px 0', fontSize: 13, color: TXTSUB }}>
            Printable property comparison sheets — available in the full app.
          </div>
        </BulkPaneShell>
      )}
      {tourOpen && (
        <TourPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setTourOpen(false)} onLogActivity={onLogActivity}
          apiByListingId={apiByListingId} portfolioAccount={portfolioAccount}
          setPflioMap={setPflioMap} reloadListings={reloadListings}
          onSaved={() => { clearSel(); setTourOpen(false); }} />
      )}
      {selectedCount > 0 && (
        <ListingsBulkBar count={selectedCount} onClear={() => { clearSel(); setSuggestOpen(false); setEmailOpen(false); setPrintOpen(false); setTourOpen(false); }}
          onAction={(key) => { setSuggestOpen(key === 'suggest'); setEmailOpen(key === 'email'); setPrintOpen(key === 'print'); setTourOpen(key === 'tour'); }} />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PortfolioTab — shows only this contact's saved listings (Portfolio API)
// ══════════════════════════════════════════════════════════════════════════
export function PortfolioTab({ contact, onLogActivity }: {
  contact: ContactRow;
  onLogActivity?: (rec: ActivityRow & { cid: string }) => void;
}) {
  const [vm, setVm] = useState<'list' | 'map'>('list');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pflioFilter, setPflioFilter] = useState('');
  const [pflioMap, setPflioMap] = useState<Record<string, string>>({});
  const [selListing, setSelListing] = useState<Listing | null>(null);
  const [selListingIdx, setSelListingIdx] = useState(0);
  const [tourOpen, setTourOpen] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);

  const portfolioData = useContactSavedListings(contact);
  const { byListingId: apiByListingId, account: portfolioAccount, reloadListings, savedListings } = portfolioData;

  const effPflio = (l: Listing) => {
    const apiRow = apiByListingId[l.id];
    if (apiRow) return fromApiStatus(apiRow.status);
    if (pflioMap[l.id] !== undefined) return pflioMap[l.id];
    return l.pflio;
  };
  const handlePflioChange = (listing: Listing, uiStatus: string) =>
    persistPflioChange({ listing, uiStatus, apiByListingId, portfolioAccount, setPflioMap, reloadListings, where: 'PortfolioTab' });

  const pflioCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of savedListings) { const ui = fromApiStatus(r.status); if (ui) c[ui] = (c[ui] || 0) + 1; }
    return c;
  }, [savedListings]);

  // Join saved-listing API rows against LISTING_DATA for full listing details
  const detailsById = useMemo(() => {
    const m: Record<string, Listing> = {};
    for (const l of LISTING_DATA) m[l.id] = l;
    return m;
  }, []);

  const filtered = useMemo(() => {
    const rows: Listing[] = [];
    for (const r of savedListings) {
      const detail = detailsById[r.listingId];
      if (!detail) continue;
      const ui = fromApiStatus(r.status);
      if (pflioFilter && ui !== pflioFilter) continue;
      rows.push(detail);
    }
    return rows;
  }, [savedListings, detailsById, pflioFilter]);

  useEffect(() => setPage(1), [pflioFilter]);

  const totalPgs = Math.max(1, Math.ceil(filtered.length / LD_PP));
  const pgItems = filtered.slice((page - 1) * LD_PP, page * LD_PP);
  const selectedListings = useMemo(() => LISTING_DATA.filter((l) => sel.has(l.id)), [sel]);
  const selectedCount = sel.size;
  const togSel = (id: string) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const clearSel = () => setSel(new Set());
  const addSel = (id: string) => setSel((p) => new Set([...p, id]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, paddingBottom: selectedCount ? 74 : 0 }}>
      {/* Live portfolio banner */}
      <LivePortfolioPanel contact={contact} hookData={portfolioData} />

      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className={'vbtn' + (vm === 'list' ? ' on' : '')} title="List" onClick={() => setVm('list')}><Ic name="List" size={13} /></button>
          <button className={'vbtn' + (vm === 'map' ? ' on' : '')} title="Map" onClick={() => setVm('map')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" /><line x1="8" y1="2" x2="8" y2="18" /><line x1="16" y1="6" x2="16" y2="22" /></svg>
          </button>
        </div>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>{filtered.length} Listings</span>
        <PortfolioFilter value={pflioFilter} counts={pflioCounts} onChange={setPflioFilter} />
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
        <div className="tbl-scroll" style={{ flex: 1, minHeight: 0 }}>
          <div style={{ paddingRight: 4 }}>
            <FullListingsTable listings={pgItems} sel={sel} onToggleSel={togSel}
              onSelectAll={() => { const all = pgItems.every((l) => sel.has(l.id)); setSel(all ? new Set() : new Set([...sel, ...pgItems.map((l) => l.id)])); }}
              effPflioFn={effPflio} onPflioChange={handlePflioChange}
              onOpenDetail={(l, i) => { setSelListing(l); setSelListingIdx(i); }} contact={contact} />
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
          contact={contact} selected={sel.has(selListing.id)}
          onToggleSelect={() => setSel((p) => { const n = new Set(p); n.has(selListing.id) ? n.delete(selListing.id) : n.add(selListing.id); return n; })} />
      )}
      {suggestOpen && (
        <BulkPaneShell title="Suggest Listings" icon="Lightbulb" contact={contact}
          selectedListings={selectedListings} onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onClose={() => setSuggestOpen(false)}>
          <div style={{ padding: '16px 0', fontSize: 13, color: TXTSUB }}>AI-powered listing suggestions — available in the full app.</div>
        </BulkPaneShell>
      )}
      {emailOpen && (
        <BulkPaneShell title="Email Marketing" icon="Mail" contact={contact}
          selectedListings={selectedListings} onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onClose={() => setEmailOpen(false)}>
          <div style={{ padding: '16px 0', fontSize: 13, color: TXTSUB }}>Email marketing builder — available in the full app.</div>
        </BulkPaneShell>
      )}
      {printOpen && (
        <BulkPaneShell title="Print Marketing" icon="Print" contact={contact}
          selectedListings={selectedListings} onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onClose={() => setPrintOpen(false)}>
          <div style={{ padding: '16px 0', fontSize: 13, color: TXTSUB }}>Print marketing builder — available in the full app.</div>
        </BulkPaneShell>
      )}
      {tourOpen && (
        <TourPane contact={contact} selectedListings={selectedListings}
          onRemove={(id) => setSel((p) => { const n = new Set(p); n.delete(id); return n; })}
          onAdd={addSel} onClose={() => setTourOpen(false)} onLogActivity={onLogActivity}
          apiByListingId={apiByListingId} portfolioAccount={portfolioAccount}
          setPflioMap={setPflioMap} reloadListings={reloadListings}
          onSaved={() => { clearSel(); setTourOpen(false); }} />
      )}
      {selectedCount > 0 && (
        <ListingsBulkBar count={selectedCount} onClear={() => { clearSel(); setSuggestOpen(false); setEmailOpen(false); setPrintOpen(false); setTourOpen(false); }}
          onAction={(key) => { setSuggestOpen(key === 'suggest'); setEmailOpen(key === 'email'); setPrintOpen(key === 'print'); setTourOpen(key === 'tour'); }} />
      )}
    </div>
  );
}
