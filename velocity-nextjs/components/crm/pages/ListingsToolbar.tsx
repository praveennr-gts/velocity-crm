"use client";
// ListingsToolbar — verbatim TS port of the legacy Listings filter toolbar
// (crm/js/detail-page.jsx:79-325 + the dual-slider LstFilter from
// crm/js/listings.jsx:1669). Renders the #eef1f6 band above the Listings tab:
// a location autocomplete-chips field + Price / Bedrooms / Bathrooms / Type /
// Sq Ft / Amenities / Acres filters, collapsing the overflow into a "More"
// dropdown as the panel narrows (ResizeObserver width measuring, mirroring
// detail-page.jsx:601-621).
//
// Filter value shapes (consumed by ListingsTab.filtered):
//   priceF / sqftF / acresF → RangeVal ('' or {min,max})
//   bedsF / bathsF          → single-select string ('2', '4+', …)
//   typeF / amenitiesF      → string[]
//   listingLocations        → string[]

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Ic } from '@/components/crm/Ic';
import { TXT, TXTNAME } from '@/lib/crm/constants';
import { useDrop } from '@/lib/crm/useDrop';
import { LISTING_TYPE_OPTIONS, LISTING_BED_OPTIONS, LISTING_BATH_OPTIONS } from '@/lib/crm/listingData';
import { vDotnetApi } from '@/lib/crm/client';

export type RangeVal = '' | { min: number; max: number };

const CHKSVG = (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" strokeWidth="3" style={{ stroke: 'var(--primary)' }}><polyline points="20 6 9 17 4 12" /></svg>
);

// ── Range constants + text/normalize helpers (listings.jsx:36-49) ──────────
export const PRICE_RANGE_MAX = 10000000;
const PRICE_RANGE_STEP = 50000;
export const SQFT_RANGE_MAX = 10000;
const SQFT_RANGE_STEP = 50;
const ACRES_RANGE_MAX = 100;
const ACRES_RANGE_STEP = 0.25;
const PRICE_PANEL_MAX = 10000000;
const PRICE_PANEL_STEP = 50000;
const SQFT_PANEL_MAX = 10000;
const SQFT_PANEL_STEP = 50;

const priceFmtShort = (v: number) => { if (v >= 1000000) return '$' + (Math.round(v / 100000) / 10) + 'M'; if (v >= 1000) return '$' + Math.round(v / 1000) + 'K'; return '$' + v; };
const priceFilterText = (v: RangeVal) => { if (!v) return ''; const min = v.min || 0; const max = v.max >= PRICE_RANGE_MAX ? '' : v.max; return `${min ? priceFmtShort(min) : 'Min'} - ${max ? priceFmtShort(max) : 'Max'}`; };
const normPriceValue = (v: RangeVal) => typeof v === 'object' && v ? { min: Math.max(0, Math.min(v.min ?? 0, PRICE_RANGE_MAX)), max: Math.max(0, Math.min(v.max ?? PRICE_RANGE_MAX, PRICE_RANGE_MAX)) } : { min: 0, max: PRICE_RANGE_MAX };
const sqftFilterText = (v: RangeVal) => { if (!v) return ''; const min = v.min || 0; const max = v.max >= SQFT_RANGE_MAX ? '' : v.max; return `${min ? min.toLocaleString() : 'Min'} - ${max ? max.toLocaleString() : 'Max'} sq ft`; };
const normSqftValue = (v: RangeVal) => typeof v === 'object' && v ? { min: Math.max(0, Math.min(v.min ?? 0, SQFT_RANGE_MAX)), max: Math.max(0, Math.min(v.max ?? SQFT_RANGE_MAX, SQFT_RANGE_MAX)) } : { min: 0, max: SQFT_RANGE_MAX };
const acresFilterText = (v: RangeVal) => { if (!v) return ''; const min = v.min || 0; const max = v.max >= ACRES_RANGE_MAX ? '' : v.max; return `${min ? min.toFixed(min % 1 ? 2 : 0) : 'Min'} - ${max ? max.toFixed(max % 1 ? 2 : 0) : 'Max'} acres`; };
const normAcresValue = (v: RangeVal) => typeof v === 'object' && v ? { min: Math.max(0, Math.min(v.min ?? 0, ACRES_RANGE_MAX)), max: Math.max(0, Math.min(v.max ?? ACRES_RANGE_MAX, ACRES_RANGE_MAX)) } : { min: 0, max: ACRES_RANGE_MAX };
const multiFilterText = (v: string[]) => Array.isArray(v) && v.length ? v.join(', ') : '';

const LISTING_AMENITIES = ['Air Conditioning', 'Outdoor Space', 'Fitness Center', 'Doorman', 'Pets Allowed', 'Fireplace', 'Washer/Dryer', 'Loft', 'Furnished', 'Garage', 'Dishwasher', 'Penthouse', 'Multi-Level'];

const MORE_FILTER_MIN_W = 120;
const MORE_LOCATION_MIN_W = 340;
const MORE_BUTTON_W = 120;

// ── LstFilter (listings.jsx:1669) — trigger chip; range variants render a
// dual-handle slider inline. ─────────────────────────────────────────────
type LstVariant = 'select' | 'multiSelect' | 'priceRange' | 'sqftRange' | 'acresRange';
function LstFilter({ label, value, options, onChange, variant }: {
  label: string;
  value: RangeVal | string | string[];
  options?: string[];
  onChange: (v: RangeVal | string | string[]) => void;
  variant?: LstVariant;
}) {
  const r = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const isPriceRange = variant === 'priceRange';
  const isSqftRange = variant === 'sqftRange';
  const isAcresRange = variant === 'acresRange';
  const isRange = isPriceRange || isSqftRange || isAcresRange;
  const rangeMax = isPriceRange ? PRICE_RANGE_MAX : isSqftRange ? SQFT_RANGE_MAX : ACRES_RANGE_MAX;
  const rangeStep = isPriceRange ? PRICE_RANGE_STEP : isSqftRange ? SQFT_RANGE_STEP : ACRES_RANGE_STEP;
  const rv = value as RangeVal;
  const [draft, setDraft] = useState(() => isSqftRange ? normSqftValue(rv) : isAcresRange ? normAcresValue(rv) : normPriceValue(rv));
  useEffect(() => { if (o && isRange) setDraft(isPriceRange ? normPriceValue(rv) : isSqftRange ? normSqftValue(rv) : normAcresValue(rv)); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [o, value, variant]);
  const triggerText = isPriceRange ? priceFilterText(rv) : isSqftRange ? sqftFilterText(rv) : isAcresRange ? acresFilterText(rv)
    : variant === 'multiSelect' ? multiFilterText(value as string[]) : (value as string);
  const hasValue = variant === 'multiSelect' ? Array.isArray(value) && value.length > 0 : !!value;
  const applyDraft = (n: { min: number; max: number }) => {
    const next = { min: Math.min(n.min, n.max), max: Math.max(n.min, n.max) };
    setDraft(next);
    onChange(next.min <= 0 && next.max >= rangeMax ? '' : next);
  };
  const toggleMulti = (x: string) => { const cur = (value as string[]) || []; onChange(cur.includes(x) ? cur.filter((v) => v !== x) : [...cur, x]); };
  return (
    <div className="fdd" ref={r}>
      <div className={'ftrig' + (o ? ' open' : '')} onClick={() => setO(!o)} style={o && isRange ? { borderRadius: 6, borderBottomColor: '#d4d4e8' } : undefined}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          {triggerText ? <span style={{ fontSize: 12, color: TXTNAME, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{triggerText}</span> : <span style={{ color: '#94a3b8', fontSize: 13 }}>{label}</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {hasValue && <span className="fclear" onClick={(e) => { e.stopPropagation(); onChange(variant === 'multiSelect' ? [] : ''); }}><Ic name="X" size={14} /></span>}
          <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : '', display: 'flex' }}><Ic name="ChevronDown" size={15} /></span>
        </div>
      </div>
      {o && isRange ? (
        <div className="fmenu" style={{ padding: 0, overflow: 'hidden', width: 420, maxWidth: 'min(420px,calc(100vw - 48px))', left: isAcresRange ? 'auto' : 0, right: isAcresRange ? 0 : 'auto', top: 'calc(100% + 6px)', borderTop: '1px solid #d4d4e8', borderRadius: 10, boxShadow: '0 12px 28px rgba(15,23,32,.14)' }}>
          <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: isPriceRange ? 'space-between' : 'flex-end' }}>
              {isPriceRange && <div style={{ fontSize: 12, color: '#64748b' }}>Currency: <span style={{ color: '#0f1f75', fontWeight: 600 }}>USD</span></div>}
              <button type="button" onClick={() => setO(false)} style={{ border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer', padding: 0, display: 'flex' }}><Ic name="X" size={16} /></button>
            </div>
            <div style={{ position: 'relative', height: 24, display: 'flex', alignItems: 'center' }}>
              <div style={{ position: 'absolute', left: 9, right: 9, top: 0, bottom: 0, display: 'flex', alignItems: 'center' }}>
                <div style={{ position: 'absolute', left: 0, right: 0, height: 8, borderRadius: 999, background: '#dbe2f1' }} />
                <div style={{ position: 'absolute', left: (draft.min / rangeMax * 100) + '%', right: (100 - draft.max / rangeMax * 100) + '%', height: 8, borderRadius: 999, background: '#11135d' }} />
                <div style={{ position: 'absolute', left: `calc(${draft.min / rangeMax * 100}% - 7px)`, width: 14, height: 14, borderRadius: '50%', background: '#fff', border: '1px solid #cbd5e1', boxShadow: '0 1px 3px rgba(0,0,0,.12)' }} />
                <div style={{ position: 'absolute', left: `calc(${draft.max / rangeMax * 100}% - 7px)`, width: 14, height: 14, borderRadius: '50%', background: '#fff', border: '1px solid #cbd5e1', boxShadow: '0 1px 3px rgba(0,0,0,.12)' }} />
              </div>
              <input className="range-dual" type="range" min={0} max={rangeMax} step={rangeStep} value={draft.min} onChange={(e) => applyDraft({ min: Math.min(+e.target.value, draft.max), max: draft.max })} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
              <input className="range-dual" type="range" min={0} max={rangeMax} step={rangeStep} value={draft.max} onChange={(e) => applyDraft({ min: draft.min, max: Math.max(+e.target.value, draft.min) })} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <input value={draft.min ? draft.min.toLocaleString() : ''} placeholder={isAcresRange ? 'Minimum' : 'Min'} onChange={(e) => { const cleaned = (e.target.value || '').replace(/[^0-9.]/g, ''); const n = isAcresRange ? parseFloat(cleaned) : parseInt(cleaned, 10); applyDraft({ min: Number.isFinite(n) ? Math.min(n, draft.max) : 0, max: draft.max }); }} style={{ height: 42, border: '1px solid #d5d9e2', borderRadius: 6, padding: '0 14px', fontSize: 13, color: '#334155', outline: 'none', minWidth: 0 }} />
              <input value={draft.max < rangeMax ? draft.max.toLocaleString() : ''} placeholder={isAcresRange ? 'Maximum' : 'Max'} onChange={(e) => { const cleaned = (e.target.value || '').replace(/[^0-9.]/g, ''); const n = isAcresRange ? parseFloat(cleaned) : parseInt(cleaned, 10); applyDraft({ min: draft.min, max: Number.isFinite(n) ? Math.max(n, draft.min) : rangeMax }); }} style={{ height: 42, border: '1px solid #d5d9e2', borderRadius: 6, padding: '0 14px', fontSize: 13, color: '#334155', outline: 'none', minWidth: 0 }} />
            </div>
          </div>
        </div>
      ) : o && variant === 'multiSelect' ? (
        <div className="fmenu">
          <div>{(options || []).map((x) => { const active = Array.isArray(value) && (value as string[]).includes(x); return <div key={x} className="fopt" onClick={() => toggleMulti(x)} style={{ display: 'flex', alignItems: 'center', gap: 10 }}><div className="fchk" style={{ flexShrink: 0 }}>{active && CHKSVG}</div><span style={{ color: active ? TXTNAME : TXT, fontWeight: active ? 600 : 400 }}>{x}</span></div>; })}</div>
        </div>
      ) : o ? (
        <div className="fmenu">
          <div>{(options || []).map((x) => <div key={x} className="fopt" onClick={() => { onChange(x); setO(false); }}><span style={{ color: value === x ? TXTNAME : TXT, fontWeight: value === x ? 600 : 400 }}>{x}</span></div>)}</div>
        </div>
      ) : null}
    </div>
  );
}

// ── AmenitiesFilter (detail-page.jsx:184) ──────────────────────────────────
function AmenitiesFilter({ selected, onChange }: { selected: string[]; onChange: (v: string[]) => void }) {
  const r = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const toggle = (v: string) => onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  return (
    <div className="fdd" ref={r}>
      <div className={'ftrig' + (o ? ' open' : '')} onClick={() => setO(!o)} style={o ? { borderRadius: 6, borderBottomColor: '#d4d4e8' } : undefined}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          {selected.length ? <span style={{ fontSize: 12, color: TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selected.join(' | ')}</span> : <span style={{ color: '#94a3b8', fontSize: 13 }}>Amenities</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {selected.length > 0 && <span className="fclear" onClick={(e) => { e.stopPropagation(); onChange([]); }}><Ic name="X" size={14} /></span>}
          <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : '', display: 'flex' }}><Ic name="ChevronDown" size={15} /></span>
        </div>
      </div>
      {o && (
        <div className="fmenu" style={{ width: 680, maxWidth: 'min(680px,calc(100vw - 48px))', left: 'auto', right: 0, padding: '12px 14px 14px', top: 'calc(100% + 6px)', borderTop: '1px solid #d4d4e8', borderRadius: 10, boxShadow: '0 12px 28px rgba(15,23,32,.14)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', columnGap: 26, rowGap: 12 }}>
            {LISTING_AMENITIES.map((x) => { const active = selected.includes(x); return <div key={x} onClick={() => toggle(x)} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 12, color: active ? TXTNAME : TXT, fontWeight: active ? 600 : 400, padding: '2px 0' }}><div style={{ width: 18, height: 18, border: '1px solid #cbd5e1', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{active && CHKSVG}</div><span>{x}</span></div>; })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Panels for collapsed (More) view (detail-page.jsx:273-303) ─────────────
function OptionListPanel({ options, value, onChange, multi }: { options: string[]; value: string | string[]; onChange: (v: string | string[]) => void; multi?: boolean }) {
  const selected = multi ? (Array.isArray(value) ? value : []) : [];
  return (
    <div>
      {options.map((x) => { const active = multi ? selected.includes(x) : value === x; return <div key={x} className="fopt" onClick={() => onChange(multi ? (active ? selected.filter((v) => v !== x) : [...selected, x]) : x)}>{multi && <div className="fchk" style={{ flexShrink: 0 }}>{active && CHKSVG}</div>}<span style={{ color: active ? TXTNAME : TXT, fontWeight: active ? 600 : 400 }}>{x}</span></div>; })}
    </div>
  );
}

function RangePanel({ value, onChange, max, step, placeholderMin, placeholderMax, showCurrency, parseMode }: {
  value: RangeVal; onChange: (v: RangeVal) => void; max: number; step: number;
  placeholderMin: string; placeholderMax: string; showCurrency?: boolean; parseMode: 'int' | 'float';
}) {
  const norm = useMemo(() => typeof value === 'object' && value ? { min: Math.max(0, Math.min(value.min ?? 0, max)), max: Math.max(0, Math.min(value.max ?? max, max)) } : { min: 0, max }, [value, max]);
  const applyDraft = (next: { min: number; max: number }) => onChange(next.min <= 0 && next.max >= max ? '' : { min: Math.min(next.min, next.max), max: Math.max(next.min, next.max) });
  const parseValue = (raw: string) => { const cleaned = (raw || '').replace(parseMode === 'float' ? /[^0-9.]/g : /[^0-9]/g, ''); const n = parseMode === 'float' ? parseFloat(cleaned) : parseInt(cleaned, 10); return Number.isFinite(n) ? n : null; };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 12 }}>
      {showCurrency && <div style={{ fontSize: 12, color: '#64748b' }}>Currency: <span style={{ color: '#0f1f75', fontWeight: 600 }}>USD</span></div>}
      <div style={{ position: 'relative', height: 24, display: 'flex', alignItems: 'center' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, height: 8, borderRadius: 999, background: '#dbe2f1' }} />
        <div style={{ position: 'absolute', left: (norm.min / max * 100) + '%', right: (100 - norm.max / max * 100) + '%', height: 8, borderRadius: 999, background: '#11135d' }} />
        <div style={{ position: 'absolute', left: `calc(${norm.min / max * 100}% - 7px)`, width: 14, height: 14, borderRadius: '50%', background: '#fff', border: '1px solid #cbd5e1', boxShadow: '0 1px 3px rgba(0,0,0,.12)' }} />
        <div style={{ position: 'absolute', left: `calc(${norm.max / max * 100}% - 7px)`, width: 14, height: 14, borderRadius: '50%', background: '#fff', border: '1px solid #cbd5e1', boxShadow: '0 1px 3px rgba(0,0,0,.12)' }} />
        <input type="range" min={0} max={max} step={step} value={norm.min} onChange={(e) => applyDraft({ min: Math.min(+e.target.value, norm.max), max: norm.max })} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
        <input type="range" min={0} max={max} step={step} value={norm.max} onChange={(e) => applyDraft({ min: norm.min, max: Math.max(+e.target.value, norm.min) })} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <input value={norm.min ? norm.min.toLocaleString() : ''} placeholder={placeholderMin} onChange={(e) => { const n = parseValue(e.target.value); applyDraft({ min: n === null ? 0 : Math.min(n, norm.max), max: norm.max }); }} style={{ height: 42, border: '1px solid #d5d9e2', borderRadius: 6, padding: '0 14px', fontSize: 13, color: '#334155', outline: 'none', minWidth: 0 }} />
        <input value={norm.max < max ? norm.max.toLocaleString() : ''} placeholder={placeholderMax} onChange={(e) => { const n = parseValue(e.target.value); applyDraft({ min: norm.min, max: n === null ? max : Math.max(n, norm.min) }); }} style={{ height: 42, border: '1px solid #d5d9e2', borderRadius: 6, padding: '0 14px', fontSize: 13, color: '#334155', outline: 'none', minWidth: 0 }} />
      </div>
    </div>
  );
}
function AcresPanel({ value, onChange }: { value: RangeVal; onChange: (v: RangeVal) => void }) {
  return <RangePanel value={value} onChange={onChange} max={ACRES_RANGE_MAX} step={ACRES_RANGE_STEP} placeholderMin="Minimum" placeholderMax="Maximum" parseMode="float" />;
}
function AmenitiesPanel({ selected, onChange }: { selected: string[]; onChange: (v: string[]) => void }) {
  const toggle = (v: string) => onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  const rows: Array<[string, string | undefined]> = [];
  for (let i = 0; i < LISTING_AMENITIES.length; i += 2) rows.push([LISTING_AMENITIES[i], LISTING_AMENITIES[i + 1]]);
  const cell = (x?: string) => { if (!x) return <div />; const active = selected.includes(x); return <div className="fopt" style={{ borderBottom: 'none' }} onClick={() => toggle(x)}><div className="fchk" style={{ flexShrink: 0 }}>{active && CHKSVG}</div><span style={{ color: active ? TXTNAME : TXT, fontWeight: active ? 600 : 400 }}>{x}</span></div>; };
  return (
    <div>
      {rows.map((row, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: i < rows.length - 1 ? '1px solid #e8eaef' : 'none' }}>{cell(row[0])}{cell(row[1])}</div>)}
    </div>
  );
}

// ── MoreFilters (detail-page.jsx:305) ──────────────────────────────────────
interface FilterItem { key: string; label: string; active: boolean; minWidth: number; node: React.ReactNode; content: React.ReactNode; }
function MoreFilters({ items, activeCount }: { items: FilterItem[]; activeCount: number }) {
  const r = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const [openKey, setOpenKey] = useState('');
  return (
    <div className="fdd" ref={r} style={{ flex: '0 0 120px', minWidth: 120, maxWidth: 120 }}>
      <div className={'ftrig' + (o ? ' open' : '')} onClick={() => setO(!o)} style={o ? { borderRadius: 6, borderBottomColor: '#d4d4e8' } : undefined}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          <span style={{ fontSize: 13, color: activeCount ? TXT : '#94a3b8', fontWeight: activeCount ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>More{activeCount ? ` (${activeCount})` : ''}</span>
        </div>
        <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : '', display: 'flex' }}><Ic name="ChevronDown" size={15} /></span>
      </div>
      {o && (
        <div className="fmenu" style={{ width: 320, maxWidth: 'min(360px,calc(100vw - 48px))', left: 'auto', right: 0, padding: 12, overflowY: 'auto', overflowX: 'hidden', maxHeight: 'min(calc(100vh - 180px),720px)', top: 'calc(100% + 6px)', borderTop: '1px solid #d4d4e8', borderRadius: 10, boxShadow: '0 12px 28px rgba(15,23,32,.14)', background: '#eef1f6' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {items.map((item) => { const isOpen = openKey === item.key; return (
              <div key={item.key} style={{ minWidth: 0, border: '1px solid #d4d4e8', borderRadius: 6, background: '#fff', overflow: 'hidden' }}>
                <button type="button" onClick={() => setOpenKey((k) => k === item.key ? '' : item.key)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '7px 12px', minHeight: 36, border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontFamily: "'Open Sans',sans-serif" }}>
                  <span style={{ flex: 1, fontSize: 13, color: item.active ? TXTNAME : '#94a3b8', fontWeight: item.active ? 600 : 400 }}>{item.label}</span>
                  <Ic name="ChevronDown" size={15} style={{ color: '#94a3b8', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
                </button>
                {isOpen && <div style={{ borderTop: '1px solid #e8eaef' }}>{item.content}</div>}
              </div>
            ); })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── ListingLocationField (detail-page.jsx:79) — chips + autocomplete + map ──
interface StateLoc { counties: string[]; cities: string[]; cityCounty: Record<string, string>; cityNeighborhoods: Record<string, string[]>; cityDistances: Record<string, Array<[string, number]>>; coords: Record<string, [number, number]>; }
const STATE_LOCATIONS: Record<string, StateLoc> = {
  'New York': {
    counties: ['Albany County', 'Bronx County', 'Erie County', 'Kings County', 'Monroe County', 'Nassau County', 'New York County', 'Onondaga County', 'Queens County', 'Richmond County', 'Suffolk County', 'Westchester County'],
    cities: ['Albany', 'Amherst', 'Bronx', 'Brooklyn', 'Buffalo', 'Cheektowaga', 'Lackawanna', 'Manhattan', 'Queens', 'Rochester', 'Staten Island', 'Syracuse', 'Tonawanda', 'Yonkers'],
    cityCounty: { Albany: 'Albany County', Amherst: 'Erie County', Bronx: 'Bronx County', Brooklyn: 'Kings County', Buffalo: 'Erie County', Cheektowaga: 'Erie County', Lackawanna: 'Erie County', Manhattan: 'New York County', Queens: 'Queens County', Rochester: 'Monroe County', 'Staten Island': 'Richmond County', Syracuse: 'Onondaga County', Tonawanda: 'Erie County', Yonkers: 'Westchester County' },
    cityNeighborhoods: { Albany: [], Amherst: [], Bronx: ['Fordham', 'Mott Haven', 'Pelham Bay', 'Riverdale', 'South Bronx'], Brooklyn: ['Bedford-Stuyvesant', 'Brooklyn Heights', 'Bushwick', 'Crown Heights', 'DUMBO', 'Park Slope', 'Williamsburg'], Buffalo: [], Cheektowaga: [], Lackawanna: [], Manhattan: ['Chelsea', 'East Village', 'Financial District', 'Greenwich Village', 'Harlem', 'Midtown East', 'Midtown West', 'SoHo', 'Tribeca', 'Upper East Side', 'Upper West Side', 'West Village'], Queens: ['Astoria', 'Flushing', 'Forest Hills', 'Jackson Heights', 'Long Island City'], Rochester: [], 'Staten Island': [], Syracuse: [], Tonawanda: [], Yonkers: [] },
    cityDistances: { Albany: [['Troy', 8.2], ['Schenectady', 16.5], ['Saratoga Springs', 34.7]], Amherst: [['Tonawanda', 4.5], ['Cheektowaga', 6.4], ['Buffalo', 11.3]], Buffalo: [['Lackawanna', 4.8], ['Cheektowaga', 7.5], ['Tonawanda', 9.2], ['Amherst', 11.3], ['Rochester', 73.2]], Cheektowaga: [['Amherst', 6.4], ['Buffalo', 7.5], ['Tonawanda', 9.0], ['Lackawanna', 10.1]], Lackawanna: [['Buffalo', 4.8], ['Cheektowaga', 10.1]], Rochester: [['Buffalo', 73.2], ['Syracuse', 87.5]], Syracuse: [['Rochester', 87.5], ['Albany', 146.0]], Tonawanda: [['Amherst', 4.5], ['Cheektowaga', 9.0], ['Buffalo', 9.2]] },
    coords: { Albany: [42.6526, -73.7562], Amherst: [42.9784, -78.7998], Bronx: [40.8448, -73.8648], Brooklyn: [40.6782, -73.9442], Buffalo: [42.8864, -78.8784], Cheektowaga: [42.9034, -78.7547], Lackawanna: [42.8259, -78.8234], Manhattan: [40.7831, -73.9712], Queens: [40.7282, -73.7949], Rochester: [43.1566, -77.6088], 'Staten Island': [40.5795, -74.1502], Syracuse: [43.0481, -76.1474], Tonawanda: [43.0203, -78.8803], Yonkers: [40.9312, -73.8987], Troy: [42.7284, -73.6918], Schenectady: [42.8142, -73.9396], 'Saratoga Springs': [43.0831, -73.7846], 'Manhattan/Chelsea': [40.7465, -74.0014], 'Manhattan/East Village': [40.7264, -73.9818], 'Manhattan/Financial District': [40.7075, -74.0113], 'Manhattan/Greenwich Village': [40.7340, -74.0028], 'Manhattan/Harlem': [40.8116, -73.9465], 'Manhattan/Midtown East': [40.7549, -73.9700], 'Manhattan/Midtown West': [40.7589, -73.9851], 'Manhattan/SoHo': [40.7233, -74.0030], 'Manhattan/Tribeca': [40.7163, -74.0086], 'Manhattan/Upper East Side': [40.7736, -73.9566], 'Manhattan/Upper West Side': [40.7870, -73.9754], 'Manhattan/West Village': [40.7359, -74.0036], 'Brooklyn/Bedford-Stuyvesant': [40.6872, -73.9418], 'Brooklyn/Brooklyn Heights': [40.6960, -73.9929], 'Brooklyn/Bushwick': [40.6944, -73.9213], 'Brooklyn/Crown Heights': [40.6694, -73.9422], 'Brooklyn/DUMBO': [40.7033, -73.9881], 'Brooklyn/Park Slope': [40.6710, -73.9814], 'Brooklyn/Williamsburg': [40.7081, -73.9571], 'Queens/Astoria': [40.7720, -73.9302], 'Queens/Flushing': [40.7654, -73.8326], 'Queens/Forest Hills': [40.7202, -73.8458], 'Queens/Jackson Heights': [40.7558, -73.8830], 'Queens/Long Island City': [40.7447, -73.9485], 'Bronx/Fordham': [40.8616, -73.8912], 'Bronx/Mott Haven': [40.8094, -73.9229], 'Bronx/Pelham Bay': [40.8519, -73.8281], 'Bronx/Riverdale': [40.8985, -73.9050], 'Bronx/South Bronx': [40.8155, -73.9064] },
  },
  'New Jersey': {
    counties: ['Atlantic County', 'Bergen County', 'Essex County', 'Hudson County', 'Mercer County', 'Middlesex County'],
    cities: ['Atlantic City', 'Hoboken', 'Jersey City', 'Newark', 'Princeton', 'Trenton'],
    cityCounty: { 'Atlantic City': 'Atlantic County', Hoboken: 'Hudson County', 'Jersey City': 'Hudson County', Newark: 'Essex County', Princeton: 'Mercer County', Trenton: 'Mercer County' },
    cityNeighborhoods: { 'Atlantic City': [], Hoboken: [], 'Jersey City': ['Downtown', 'Greenville', 'Heights', 'Journal Square', 'Newport', 'West Side'], Newark: ['Downtown', 'Forest Hill', 'Ironbound', 'North Newark', 'Weequahic'], Princeton: [], Trenton: [] },
    cityDistances: { 'Atlantic City': [['Margate City', 4.8], ['Pleasantville', 5.2], ['Ventnor City', 3.4]], Hoboken: [['Weehawken', 1.7], ['Jersey City', 2.1], ['Union City', 2.6]], Princeton: [['Lawrence Township', 4.2], ['Trenton', 11.5]], Trenton: [['Hamilton', 4.8], ['Princeton', 11.5]] },
    coords: { 'Atlantic City': [39.3643, -74.4229], Hoboken: [40.7440, -74.0324], 'Jersey City': [40.7178, -74.0431], Newark: [40.7357, -74.1724], Princeton: [40.3573, -74.6672], Trenton: [40.2206, -74.7597], 'Margate City': [39.3290, -74.5046], Pleasantville: [39.3893, -74.5210], 'Ventnor City': [39.3404, -74.4779], Weehawken: [40.7686, -74.0204], 'Union City': [40.7795, -74.0238], 'Lawrence Township': [40.2978, -74.7297], Hamilton: [40.2098, -74.6727] },
  },
  Connecticut: {
    counties: ['Fairfield County', 'Hartford County', 'Litchfield County', 'New Haven County'],
    cities: ['Bridgeport', 'Greenwich', 'Hartford', 'New Haven', 'Stamford', 'Waterbury'],
    cityCounty: { Bridgeport: 'Fairfield County', Greenwich: 'Fairfield County', Hartford: 'Hartford County', 'New Haven': 'New Haven County', Stamford: 'Fairfield County', Waterbury: 'New Haven County' },
    cityNeighborhoods: { Bridgeport: [], Greenwich: [], Hartford: ['Asylum Hill', 'Downtown', 'Frog Hollow', 'South End', 'West End'], 'New Haven': ['Downtown', 'East Rock', 'Westville', 'Wooster Square', 'Yale Area'], Stamford: ['Downtown', 'North Stamford', 'Shippan', 'Springdale'], Waterbury: [] },
    cityDistances: { Bridgeport: [['Stratford', 4.7], ['Fairfield', 5.6], ['Stamford', 26.0]], Greenwich: [['Port Chester', 2.5], ['Stamford', 6.4]], Waterbury: [['Wolcott', 5.3], ['Naugatuck', 6.8]] },
    coords: { Bridgeport: [41.1865, -73.1952], Greenwich: [41.0262, -73.6282], Hartford: [41.7658, -72.6734], 'New Haven': [41.3083, -72.9279], Stamford: [41.0534, -73.5387], Waterbury: [41.5582, -73.0515], Stratford: [41.1845, -73.1331], Fairfield: [41.1408, -73.2613], 'Port Chester': [41.0009, -73.6643], Wolcott: [41.6020, -72.9959], Naugatuck: [41.4859, -73.0509] },
  },
};
const countFor = (loc: string) => ((loc.length * 7) % 26) + 3;
type ChipCtx = { kind: 'county' | 'cityWithNbhd' | 'cityNoNbhd'; name: string; state: string } | { kind: 'neighborhood'; name: string; parentCity: string; state: string } | { kind: 'unknown' } | { kind: 'default' };
const classifyChip = (v: string): ChipCtx => {
  for (const stName in STATE_LOCATIONS) {
    const s = STATE_LOCATIONS[stName];
    if ((s.counties || []).includes(v)) return { kind: 'county', name: v, state: stName };
    if ((s.cities || []).includes(v)) { const nbhd = (s.cityNeighborhoods || {})[v] || []; return { kind: nbhd.length ? 'cityWithNbhd' : 'cityNoNbhd', name: v, state: stName }; }
    const nb = s.cityNeighborhoods || {};
    for (const city in nb) { if ((nb[city] || []).includes(v)) return { kind: 'neighborhood', name: v, parentCity: city, state: stName }; }
  }
  return { kind: 'unknown' };
};
const headerLabel = (chip: string) => { const k = classifyChip(chip); if (k.kind === 'county') return 'Cities In ' + k.name; if (k.kind === 'cityWithNbhd') return k.name + ' Neighborhoods'; if (k.kind === 'cityNoNbhd') return 'Cities Nearby ' + k.name; if (k.kind === 'neighborhood') return k.name + ' In ' + k.parentCity; return chip; };

function ListingLocationField({ values, onChange, onLocationRegionFilter }: { values: string[]; onChange: (v: string[]) => void; onLocationRegionFilter?: (displayName: string, regionFilter: string) => void }) {
  const r = useRef<HTMLDivElement | null>(null);
  const iRef = useRef<HTMLInputElement | null>(null);
  const [o, setO] = useDrop(r);
  const [q, setQ] = useState('');
  const [apiSuggs, setApiSuggs] = useState<null | {
    cities: any[]; states: any[]; counties: any[]; neighborhoods: any[];
    zipcode: any[]; regions: any[]; address: any[]; listingId: any[];
    agents?: any[] | null;
  }>(null);
  const [apiLoading, setApiLoading] = useState(false);

  // Debounced API call when user types 2+ chars
  useEffect(() => {
    if (q.trim().length < 2) { setApiSuggs(null); return; }
    const t = setTimeout(async () => {
      setApiLoading(true);
      try {
        const r = await (vDotnetApi as any).getLocationSuggest(q.trim(), true);
        setApiSuggs(r as any);
      } catch { setApiSuggs(null); }
      finally { setApiLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [dropPos, setDropPos] = useState<{ top: number; left: number; right: number } | null>(null);
  const [activePrimary, setActivePrimary] = useState<string | null>(null);
  const [hdrOpen, setHdrOpen] = useState(false);
  const hdrRef = useRef<HTMLDivElement | null>(null);
  const markersRef = useRef<L.Marker[]>([]);
  const lastFitRef = useRef<string | null>(null);

  useEffect(() => { if (activePrimary && !values.includes(activePrimary)) setActivePrimary(null); }, [values, activePrimary]);
  useEffect(() => { if (!hdrOpen) return; const h = (e: MouseEvent) => { if (hdrRef.current && !hdrRef.current.contains(e.target as Node)) setHdrOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [hdrOpen]);

  const defaultPrimary = values.length ? values.slice().sort((a, b) => countFor(b) - countFor(a))[0] : null;
  const primary = (activePrimary && values.includes(activePrimary)) ? activePrimary : defaultPrimary;
  const ctx = primary ? classifyChip(primary) : { kind: 'default' as const };
  const showMap = ctx.kind === 'cityWithNbhd' || ctx.kind === 'cityNoNbhd' || ctx.kind === 'neighborhood';

  useEffect(() => { if (!mapRef.current) return; const tick = () => { if (mapRef.current) mapRef.current.invalidateSize(); }; const id = setInterval(tick, 16); setTimeout(() => clearInterval(id), 340); return () => clearInterval(id); }, [showMap]);
  useEffect(() => {
    if (!o) { setDropPos(null); return; }
    if (!r.current) return;
    const rect = r.current.getBoundingClientRect();
    const outer = r.current.parentElement?.parentElement?.parentElement;
    const PAD = 24;
    if (outer) { const or = outer.getBoundingClientRect(); const fullRight = Math.max(PAD, window.innerWidth - or.right + PAD); const leftX = or.left + PAD; const rightX = showMap ? fullRight : Math.max(fullRight, window.innerWidth - (leftX + (or.width - PAD * 2) / 2)); setDropPos({ top: rect.bottom + 6, left: leftX, right: rightX }); }
    else setDropPos({ top: rect.bottom + 6, left: rect.left, right: PAD });
  }, [o, showMap]);

  const panelContext = useMemo(() => {
    const s = 'state' in ctx ? STATE_LOCATIONS[ctx.state] : null;
    let header: { prefix: string; emphasis: string; suffix: string } = { prefix: '', emphasis: 'All Cities', suffix: '' };
    let rawItems: Array<[string, number | null]> = [];
    let showDistance = false;
    if (ctx.kind === 'county' && s) { header = { prefix: 'Cities In', emphasis: ctx.name, suffix: '' }; const cc = s.cityCounty || {}; rawItems = Object.keys(cc).filter((c) => cc[c] === ctx.name).sort().map((n) => [n, null]); }
    else if (ctx.kind === 'cityWithNbhd' && s) { header = { prefix: '', emphasis: ctx.name, suffix: 'Neighborhoods' }; rawItems = ((s.cityNeighborhoods || {})[ctx.name] || []).slice().sort().map((n) => [n, null]); }
    else if (ctx.kind === 'cityNoNbhd' && s) { header = { prefix: 'Cities Nearby', emphasis: ctx.name, suffix: '' }; showDistance = true; const nearby = ((s.cityDistances || {})[ctx.name] || []).filter(([, d]) => d <= 30).sort((a, b) => a[1] - b[1]).slice(0, 50); rawItems = [[ctx.name, null], ...nearby]; }
    else if (ctx.kind === 'neighborhood' && s) { header = { prefix: '', emphasis: ctx.name, suffix: 'In ' + ctx.parentCity }; const nbhds = ((s.cityNeighborhoods || {})[ctx.parentCity] || []).slice().sort().filter((n) => n !== ctx.name); rawItems = [[ctx.name, null], ...nbhds.map((n) => [n, null] as [string, null])]; }
    else { const all = new Set<string>(); for (const stName in STATE_LOCATIONS) (STATE_LOCATIONS[stName].cities || []).forEach((c) => all.add(c)); rawItems = Array.from(all).sort().map((n) => [n, null]); }
    return { header, items: rawItems, showDistance };
  }, [ctx]);

  const filteredItems = q.trim() ? panelContext.items.filter(([n]) => n.toLowerCase().includes(q.trim().toLowerCase())) : panelContext.items;
  const [initialValues, setInitialValues] = useState(values);
  useEffect(() => { if (o) setInitialValues(values); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [o]);
  const hasNewLocation = useMemo(() => { if (!o) return false; if (values.length !== initialValues.length) return true; return values.some((v) => !initialValues.includes(v)); }, [o, values, initialValues]);
  const toggleValue = (v: string) => { if (values.includes(v)) onChange(values.filter((x) => x !== v)); else onChange([...values, v]); };
  const removeValue = useCallback((v: string) => onChange(values.filter((x) => x !== v)), [onChange, values]);

  const MAX_VISIBLE_CHIPS = 1;
  const visibleChips = values.slice(0, MAX_VISIBLE_CHIPS);
  const hiddenChips = values.slice(MAX_VISIBLE_CHIPS);
  const hiddenCount = hiddenChips.length;
  const [moreOpen, setMoreOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const morePopRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (hiddenCount === 0) setMoreOpen(false); }, [hiddenCount]);
  useEffect(() => { if (!moreOpen) return; const h = (e: MouseEvent) => { if (moreBtnRef.current && moreBtnRef.current.contains(e.target as Node)) return; if (morePopRef.current && morePopRef.current.contains(e.target as Node)) return; setMoreOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [moreOpen]);

  // Leaflet mini-map lifecycle
  useEffect(() => {
    if (!o || !mapDivRef.current || mapRef.current) return;
    const m = L.map(mapDivRef.current, { zoomControl: false, attributionControl: false, scrollWheelZoom: false }).setView([40.7306, -73.9352], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(m);
    mapRef.current = m;
    setTimeout(() => m.invalidateSize(), 60);
    return () => { if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } markersRef.current = []; lastFitRef.current = null; };
  }, [o]);
  const findCoords = (loc: string, parent: string | null): [number, number] | null => { const key = parent ? parent + '/' + loc : loc; for (const stName in STATE_LOCATIONS) { const c = (STATE_LOCATIONS[stName].coords || {})[key]; if (c) return c; } return null; };
  useEffect(() => {
    if (!mapRef.current) return;
    markersRef.current.forEach((m) => m.remove()); markersRef.current = [];
    if (!showMap) return;
    const parent = ctx.kind === 'cityWithNbhd' ? ctx.name : ctx.kind === 'neighborhood' ? ctx.parentCity : null;
    const bounds: Array<[number, number]> = [];
    filteredItems.forEach(([loc]) => {
      const c = findCoords(loc, parent); if (!c) return;
      const checked = values.includes(loc);
      const html = '<div style="width:26px;height:26px;border-radius:6px;border:2px solid var(--primary);background:' + (checked ? 'var(--primary)' : '#fff') + ';box-shadow:0 2px 4px rgba(15,23,32,.25);display:flex;align-items:center;justify-content:center;cursor:pointer;">' + (checked ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : '') + '</div>';
      const icon = L.divIcon({ className: 'loc-pin', html, iconSize: [26, 26], iconAnchor: [13, 13] });
      const m = L.marker(c, { icon }).addTo(mapRef.current!);
      m.on('click', () => toggleValue(loc));
      markersRef.current.push(m);
      bounds.push(c);
    });
    const fitKey = ctx.kind + '|' + ('name' in ctx ? ctx.name : '') + '|' + filteredItems.length;
    if (bounds.length && fitKey !== lastFitRef.current) { if (bounds.length > 1) mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 }); else mapRef.current.setView(bounds[0], 12); lastFitRef.current = fitKey; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredItems, values, showMap, o, ctx]);

  return (
    <div ref={r} className="sw" style={{ flex: 2, minWidth: 0, position: 'relative' }}>
      <div className="sb" onClick={() => { iRef.current?.focus(); if (values.length > 0) setO(true); }} style={{ gap: 8, height: 36, padding: '0 12px', display: 'flex', alignItems: 'center', flexWrap: 'nowrap', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'stretch', gap: 0, flexWrap: 'nowrap', flex: 1, minWidth: 0, marginLeft: -12, marginRight: 0, height: 36 }}>
          {visibleChips.map((loc) => (
            <div key={loc} style={{ display: 'flex', alignItems: 'stretch', maxWidth: '100%' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', fontSize: 13, fontWeight: 600, color: '#8c97a8', whiteSpace: 'nowrap', padding: '0 12px', lineHeight: 1, background: '#f5f7fb', borderRight: '1px solid #d9deee', height: '100%' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{loc}</span>
                <button type="button" onClick={(e) => { e.stopPropagation(); removeValue(loc); }} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 14, height: 14, borderRadius: 999, border: 'none', color: '#94a3b8', cursor: 'pointer', transition: 'background .15s,color .15s', background: 'transparent', padding: 0, marginLeft: 2 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e0e7ff'; e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#94a3b8'; }}><Ic name="X" size={10} /></button>
              </div>
            </div>
          ))}
          {hiddenCount > 0 && (
            <div style={{ position: 'relative', display: 'flex', alignItems: 'stretch' }}>
              <button ref={moreBtnRef} type="button" onClick={(e) => { e.stopPropagation(); setMoreOpen((v) => !v); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, color: '#8c97a8', whiteSpace: 'nowrap', padding: '0 12px', lineHeight: 1, background: moreOpen ? '#eaeef9' : '#f5f7fb', border: 'none', borderRight: '1px solid #d9deee', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", height: '100%' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#eaeef9'; }} onMouseLeave={(e) => { e.currentTarget.style.background = moreOpen ? '#eaeef9' : '#f5f7fb'; }}>+{hiddenCount} more</button>
              {moreOpen && (() => { const br = moreBtnRef.current?.getBoundingClientRect(); return (
                <div ref={morePopRef} onClick={(e) => e.stopPropagation()} style={{ position: 'fixed', top: (br ? br.bottom + 6 : 0), left: (br ? br.left : 0), minWidth: 220, maxWidth: 320, background: '#fff', border: '1px solid #d9deee', borderRadius: 8, boxShadow: '0 12px 28px rgba(15,23,32,.14)', padding: 6, zIndex: 1200, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {hiddenChips.map((loc) => (
                    <div key={loc} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 6px', borderRadius: 6, transition: 'background .12s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f7fb'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                      <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: '#8c97a8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{loc}</span>
                      <button type="button" onClick={(e) => { e.stopPropagation(); removeValue(loc); }} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: 999, border: 'none', color: '#94a3b8', cursor: 'pointer', background: 'transparent', padding: 0, flexShrink: 0 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#eef2ff'; e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#94a3b8'; }}><Ic name="X" size={10} /></button>
                    </div>
                  ))}
                </div>
              ); })()}
            </div>
          )}
          <input ref={iRef} value={q} onFocus={() => { if (values.length > 0 || q.length > 0) setO(true); }} onChange={(e) => { setQ(e.target.value); setO(e.target.value.length > 0); }} onKeyDown={(e) => { if (e.key === 'Backspace' && !q && values.length) removeValue(values[values.length - 1]); }} placeholder={values.length ? 'Add Location' : 'Enter Location'} style={{ border: 'none', outline: 'none', fontSize: 13, color: '#334155', background: 'transparent', flex: 1, minWidth: 60, width: '100%', fontFamily: "'Open Sans',sans-serif", padding: values.length ? '0 12px' : '0', alignSelf: 'stretch' }} />
        </div>
      </div>
      {o && (
        <div style={{ position: 'fixed', top: dropPos?.top || 0, left: dropPos?.left || 0, right: dropPos?.right || 0, opacity: dropPos ? 1 : 0, background: '#fff', border: '1px solid #d9deee', borderRadius: 10, boxShadow: '0 16px 32px rgba(15,23,32,.12)', zIndex: 90, overflow: 'hidden', transition: 'right .3s cubic-bezier(.4,0,.2,1)', height: 'fit-content' }}>
          <div style={{ display: 'flex', minHeight: 0, alignItems: 'flex-start' }}>
            <div style={{ flex: showMap ? '1 1 50%' : '0 0 auto', minWidth: showMap ? undefined : '100%', display: 'flex', flexDirection: 'column', borderRight: showMap ? '1px solid #e2e8f0' : 'none', transition: 'flex-basis .3s cubic-bezier(.4,0,.2,1)' }}>
              <div style={{ padding: '14px 20px', display: 'flex', flexDirection: 'column', flex: '0 0 auto' }}>
                {(values.length > 0 && q.trim().length < 2) && <div style={{ fontSize: 12, color: '#64748b', marginBottom: 12, fontWeight: 600, display: 'flex', alignItems: 'baseline', gap: 6, position: 'relative' }}>
                  {values.length > 1 ? (
                    <div ref={hdrRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
                      <div onClick={() => setHdrOpen((v) => !v)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' }}>
                        {panelContext.header.prefix && <span>{panelContext.header.prefix}</span>}
                        <span style={{ color: '#334155' }}>{panelContext.header.emphasis}</span>
                        {panelContext.header.suffix && <span>{panelContext.header.suffix}</span>}
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ transform: hdrOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><polyline points="6 9 12 15 18 9" /></svg>
                      </div>
                      {hdrOpen && (
                        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, minWidth: 200, background: '#fff', border: '1px solid #d9deee', borderRadius: 8, boxShadow: '0 12px 28px rgba(15,23,32,.14)', padding: 6, zIndex: 130, display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {values.map((v) => { const isActive = v === primary; return <div key={v} onClick={() => { setActivePrimary(v); setHdrOpen(false); }} style={{ padding: '6px 10px', borderRadius: 5, fontSize: 12, fontWeight: isActive ? 700 : 500, color: isActive ? 'var(--primary)' : '#334155', background: isActive ? '#eef2ff' : 'transparent', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = '#f5f7fb'; }} onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}>{headerLabel(v)}</div>; })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>{panelContext.header.prefix && <span>{panelContext.header.prefix}</span>}<span style={{ color: '#334155' }}>{panelContext.header.emphasis}</span>{panelContext.header.suffix && <span>{panelContext.header.suffix}</span>}</>
                  )}
                  {panelContext.showDistance && <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 600, color: '#94a3b8', letterSpacing: '.04em', textTransform: 'uppercase' }}>Miles</span>}
                </div>}
                {q.trim().length >= 2 ? (
                  /* API-powered suggestions when typing */
                  <div style={{ overflowY: 'auto', maxHeight: 360 }}>
                    {apiLoading && <div style={{ fontSize: 12, color: '#94a3b8', padding: '8px 0' }}>Searching…</div>}
                    {!apiLoading && apiSuggs && (() => {
                      const mkGroup = (label: string, items: any[], getLabel: (x: any) => string, isListing = false) => {
                        if (!items || items.length === 0) return null;
                        return (
                          <div key={label} style={{ marginBottom: 10 }}>
                            <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 4 }}>{label}</div>
                            {items.slice(0, 8).map((x: any, i: number) => {
                              const lbl = getLabel(x);
                              if (isListing) {
                                // Listings go to detail page — not a chip
                                const id = x.idListing || x.idMLS || '';
                                return (
                                  <a key={i} href={'/listings/' + encodeURIComponent(id)} target="_blank" rel="noreferrer"
                                    style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', cursor: 'pointer', fontSize: 12, color: 'var(--primary)', textDecoration: 'none' }}
                                    onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary-h, #4a43c9)'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--primary)'; }}>
                                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lbl}</span>
                                  </a>
                                );
                              }
                              const checked = values.includes(lbl);
                              return (
                                <div key={i} onClick={() => { const rf=(x as any).regionFilter; toggleValue(lbl); if(rf && !checked && onLocationRegionFilter) onLocationRegionFilter(lbl,rf); }} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', cursor: 'pointer', fontSize: 12, color: '#334155' }}>
                                  <div style={{ width: 14, height: 14, border: checked ? '1.5px solid var(--primary)' : '1.5px solid #cbd5e1', borderRadius: 2, background: checked ? 'var(--primary)' : '#fff', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{checked && <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}</div>
                                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lbl}</span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      };
                      const s = apiSuggs;
                      return (
                        <>
                          {mkGroup('Cities', s.cities, (x) => x.displayName || x.city || x.name || '')}
                          {mkGroup('States', s.states, (x) => x.displayName || x.state || x.name || '')}
                          {mkGroup('Counties', s.counties, (x) => x.displayName || x.name || '')}
                          {mkGroup('Neighborhoods', s.neighborhoods, (x) => x.displayName || x.name || '')}
                          {mkGroup('Zip Codes', s.zipcode, (x) => x.displayName || x.name || '')}
                          {mkGroup('Regions', s.regions, (x) => x.displayName || x.name || '')}
                          {mkGroup('Addresses', s.address, (x) => (x.address || x.addressDisplay || '') + (x.addrCity ? ', ' + x.addrCity : '') + (x.price ? ' — ' + x.price : ''), true)}
                          {mkGroup('MLS / Listing IDs', s.listingId, (x) => (x.idMLS || x.idListing || '') + (x.address ? ' — ' + x.address : ''), true)}
                          {s.agents && s.agents.length > 0 && mkGroup('Agents', s.agents, (x) => x.name || x.id || '')}
                          {!s.cities.length && !s.states.length && !s.counties.length && !s.neighborhoods.length && !s.zipcode.length && !s.address.length && !s.listingId.length && (
                            <div style={{ fontSize: 12, color: '#94a3b8', padding: '8px 0' }}>No results for "{q.trim()}"</div>
                          )}
                        </>
                      );
                    })()}
                    {!apiLoading && !apiSuggs && <div style={{ fontSize: 12, color: '#94a3b8', padding: '8px 0' }}>Type to search locations, MLS IDs, or agents…</div>}
                  </div>
                ) : (
                  /* No keyword — show search prompt */
                  <div style={{ fontSize: 12, color: '#94a3b8', padding: '8px 0', fontStyle: 'italic' }}>
                    Type to search cities, states, zip codes, MLS IDs, or agents…
                  </div>
                )}
              </div>
            </div>
            <div ref={mapDivRef} style={{ flex: showMap ? '1 1 50%' : '0 0 0%', minHeight: 0, background: '#e5e7eb', overflow: 'hidden', transition: 'flex-basis .3s cubic-bezier(.4,0,.2,1)' }} />
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// ListingsToolbar — the #eef1f6 band rendered above the Listings tab.
// ══════════════════════════════════════════════════════════════════════════
export interface ListingsToolbarProps {
  listingLocations: string[]; setListingLocations: (v: string[]) => void;
  onLocationRegionFilter?: (displayName: string, regionFilter: string) => void;
  priceF: RangeVal; setPriceF: (v: RangeVal) => void;
  bedsF: string; setBedsF: (v: string) => void;
  bathsF: string; setBathsF: (v: string) => void;
  typeF: string[]; setTypeF: (v: string[]) => void;
  sqftF: RangeVal; setSqftF: (v: RangeVal) => void;
  amenitiesF: string[]; setAmenitiesF: (v: string[]) => void;
  acresF: RangeVal; setAcresF: (v: RangeVal) => void;
}

export function ListingsToolbar(props: ListingsToolbarProps) {
  const {
    listingLocations, setListingLocations, onLocationRegionFilter,
    priceF, setPriceF, bedsF, setBedsF, bathsF, setBathsF,
    typeF, setTypeF, sqftF, setSqftF, amenitiesF, setAmenitiesF, acresF, setAcresF,
  } = props;
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const [toolbarW, setToolbarW] = useState(9999);
  useEffect(() => {
    const el = toolbarRef.current; if (!el) return;
    const upd = () => setToolbarW(el.clientWidth || 9999);
    upd();
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(upd); ro.observe(el); return () => ro.disconnect(); }
    window.addEventListener('resize', upd); return () => window.removeEventListener('resize', upd);
  }, []);

  const items: FilterItem[] = useMemo(() => [
    { key: 'price', label: 'Price', active: !!priceF, minWidth: MORE_FILTER_MIN_W, node: <LstFilter label="Price" value={priceF} onChange={(v) => setPriceF(v as RangeVal)} variant="priceRange" />, content: <RangePanel value={priceF} onChange={setPriceF} max={PRICE_PANEL_MAX} step={PRICE_PANEL_STEP} placeholderMin="Min" placeholderMax="Max" showCurrency parseMode="int" /> },
    { key: 'beds', label: 'Bedrooms', active: !!bedsF, minWidth: MORE_FILTER_MIN_W, node: <LstFilter label="Bedrooms" value={bedsF} options={LISTING_BED_OPTIONS} onChange={(v) => setBedsF(v as string)} variant="select" />, content: <OptionListPanel options={LISTING_BED_OPTIONS} value={bedsF} onChange={(v) => setBedsF(v as string)} /> },
    { key: 'baths', label: 'Bathrooms', active: !!bathsF, minWidth: MORE_FILTER_MIN_W, node: <LstFilter label="Bathrooms" value={bathsF} options={LISTING_BATH_OPTIONS} onChange={(v) => setBathsF(v as string)} variant="select" />, content: <OptionListPanel options={LISTING_BATH_OPTIONS} value={bathsF} onChange={(v) => setBathsF(v as string)} /> },
    { key: 'type', label: 'Type', active: Array.isArray(typeF) && typeF.length > 0, minWidth: MORE_FILTER_MIN_W, node: <LstFilter label="Type" value={typeF} options={LISTING_TYPE_OPTIONS} onChange={(v) => setTypeF(v as string[])} variant="multiSelect" />, content: <OptionListPanel options={LISTING_TYPE_OPTIONS} value={typeF} onChange={(v) => setTypeF(v as string[])} multi /> },
    { key: 'sqft', label: 'Sq Ft', active: !!sqftF, minWidth: MORE_FILTER_MIN_W, node: <LstFilter label="Sq Ft" value={sqftF} onChange={(v) => setSqftF(v as RangeVal)} variant="sqftRange" />, content: <RangePanel value={sqftF} onChange={setSqftF} max={SQFT_PANEL_MAX} step={SQFT_PANEL_STEP} placeholderMin="Min" placeholderMax="Max" parseMode="int" /> },
    { key: 'amenities', label: 'Amenities', active: Array.isArray(amenitiesF) && amenitiesF.length > 0, minWidth: MORE_FILTER_MIN_W, node: <AmenitiesFilter selected={amenitiesF} onChange={setAmenitiesF} />, content: <AmenitiesPanel selected={amenitiesF} onChange={setAmenitiesF} /> },
    { key: 'acres', label: 'Acres', active: !!acresF, minWidth: MORE_FILTER_MIN_W, node: <LstFilter label="Acres" value={acresF} onChange={(v) => setAcresF(v as RangeVal)} variant="acresRange" />, content: <AcresPanel value={acresF} onChange={setAcresF} /> },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [priceF, bedsF, bathsF, typeF, sqftF, amenitiesF, acresF]);

  const locationMinW = MORE_LOCATION_MIN_W;
  const baseUsed = locationMinW;
  let visibleCount = items.length;
  let hiddenFilters: FilterItem[] = [];
  for (let i = items.length; i >= 0; i--) {
    const used = baseUsed + items.slice(0, i).reduce((sum, item) => sum + item.minWidth, 0) + (i < items.length ? MORE_BUTTON_W : 0);
    if (used <= toolbarW || i === 0) { visibleCount = i; hiddenFilters = items.slice(i); break; }
  }
  const visibleFilters = items.slice(0, visibleCount);
  const hiddenActiveCount = hiddenFilters.reduce((n, item) => n + (item.active ? 1 : 0), 0);

  return (
    <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '12px 24px', flexShrink: 0 }}>
      <div ref={toolbarRef} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <div style={{ flex: `1 1 ${locationMinW}px`, minWidth: locationMinW }}>
          <ListingLocationField values={listingLocations} onChange={setListingLocations} onLocationRegionFilter={onLocationRegionFilter} />
        </div>
        {visibleFilters.map((item) => <div key={item.key} style={{ flex: `1 1 ${item.minWidth}px`, minWidth: item.minWidth }}>{item.node}</div>)}
        {!!hiddenFilters.length && <MoreFilters items={hiddenFilters} activeCount={hiddenActiveCount} />}
      </div>
    </div>
  );
}
