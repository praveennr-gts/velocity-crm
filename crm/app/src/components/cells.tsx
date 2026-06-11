// Inline editable cell components — ported verbatim from crm/js/cells.jsx
// and crm/js/ui.jsx. These are used everywhere there's a contact list:
// dashboard's Active Clients, the Contacts list/grid/kanban, and the
// detail panel. Same components, same styles, same UX.
//
// Components in this file:
//  • StatusCell   — single-select status dropdown with "None" sentinel
//  • SourceCell   — single-select source dropdown (with "None" + manage)
//  • MultiCell    — multi-select (checkbox) dropdown with overflow display
//  • FmtMulti     — comma + "+N" overflow renderer used by MultiCell
//
// All four share the same flip-on-overflow behavior: dropdown opens
// below by default, flips to above when there isn't room. Same keyboard
// affordance (typing a letter jumps the scroll to the first matching
// option). Same .st-cell / .st-open / .st-open-up CSS classes from
// global.css for the focused/open styling.

import { useEffect, useLayoutEffect, useRef, useState, Fragment, type CSSProperties } from 'react';
import { Ic, type IcName } from './Ic';
import SDot from './SDot';
import { useDrop } from '../lib/useDrop';
import { TXT, TXTSUB, TXTNAME, DD_WRAP_OPEN } from '../lib/constants';

// Placeholder colour for the empty state of the compact (Grid card) cells —
// shows the field name in a consistently subtle tone.
const PH = '#cbd5e1';
// Resting leading-icon colour for the compact cells — matches the phone icon
// (PhI #b0b8c4) so all the card's utility icons share one light tone and the
// values stand out. Note: when a dropdown is open the icon stays TXTSUB
// (unchanged), per request.
const ICON_MUTE = '#b0b8c4';

// ── PLUS / CHECK SVG sprites ───────────────────────────────
// Re-declared here (not imported) so this file is self-contained — the
// originals live as module-scope constants in crm/js/ui.jsx.
const CHKSVG = (
  <Ic name="Check" size={10} strokeWidth={3} style={{ color: 'var(--primary)' }} />
);

// ── FmtMulti ───────────────────────────────────────────────
// Renders "Buyer, Seller +1" — measures each item against the
// available width and truncates with a "+N" badge for the overflow
// count. Re-measures on resize via ResizeObserver. Used by MultiCell
// and elsewhere in the list/detail views.
export function FmtMulti({ items, countColor }: { items?: string[] | null; countColor?: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [vis, setVis] = useState(1);
  const GAP = 4;
  const measure = () => {
    if (!ref.current || !items || items.length <= 1) {
      setVis(items ? items.length : 0);
      return;
    }
    const el = ref.current;
    const totalW = el.getBoundingClientRect().width;
    if (!totalW) return;
    const cs = getComputedStyle(el);
    const cv = document.createElement('canvas').getContext('2d');
    if (!cv) return;
    cv.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const sepW = cv.measureText(', ').width;
    let used = 0; let fit = 0;
    for (let i = 0; i < items.length; i++) {
      const iw = cv.measureText(items[i]).width;
      const rem = items.length - (i + 1);
      const cw = rem > 0 ? cv.measureText('+' + rem).width + GAP : 0;
      const need = (i > 0 ? sepW : 0) + iw + cw;
      if (used + need <= totalW || i === 0) {
        used += (i > 0 ? sepW : 0) + iw;
        fit = i + 1;
      } else break;
    }
    setVis(fit);
  };
  useLayoutEffect(measure, [items]);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(measure);
    ro.observe(ref.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  if (!items || !items.length) return null;
  const shown = items.slice(0, vis);
  const rem = items.length - vis;
  return (
    <span ref={ref} style={{ display: 'flex', alignItems: 'center', minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap' }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{shown.join(', ')}</span>
      {rem > 0 && (
        <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, color: countColor || '#94a3b8', marginLeft: GAP, whiteSpace: 'nowrap' }}>+{rem}</span>
      )}
    </span>
  );
}

// ── StatusCell ─────────────────────────────────────────────
// Single-select dropdown. "None" sentinel maps to "" on save. Hides
// the currently-selected value from the dropdown (standard pattern).
// Inactive renders muted (TXTSUB) so it recedes when scanning lists.
export function StatusCell({
  value, options, onUpdate, width, compact, icon, placeholder,
}: { value: string; options: readonly string[] | string[]; onUpdate: (v: string) => void; width?: number; compact?: boolean; icon?: IcName; placeholder?: string }) {
  const r = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const [flip, setFlip] = useState(false);
  const isEmpty = !value;
  const isInactive = value === 'Inactive';
  // "None" is a UI sentinel — hide when current value is already empty
  // (can't pick what's already selected). Otherwise filter out current.
  const filteredOpts = options.filter((s) => (s === 'None' ? !isEmpty : s !== value));
  const SW = width ?? 106;
  const doOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!o && r.current) {
      const rect = r.current.getBoundingClientRect();
      setFlip(rect.bottom + 200 > window.innerHeight);
    }
    setO(!o);
  };
  useEffect(() => {
    if (!o) return;
    const ROW_H = 36;
    const kh = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setO(false); return; }
      const ch = e.key.toLowerCase();
      if (ch.length === 1 && ch >= 'a' && ch <= 'z' && scrollRef.current) {
        const idx = filteredOpts.findIndex((x) => x.toLowerCase().startsWith(ch));
        if (idx >= 0) scrollRef.current.scrollTop = idx * ROW_H;
      }
    };
    document.addEventListener('keydown', kh);
    return () => document.removeEventListener('keydown', kh);
  }, [o, filteredOpts, setO]);
  return (
    <div ref={r} style={{ position: 'relative', ...(compact ? { flex: 1, minWidth: 0 } : { width: SW }), ...(o ? DD_WRAP_OPEN : {}) }}>
      {compact ? (
        <div className={'st-cell' + (o ? (flip ? ' st-open-up' : ' st-open') : '')} onClick={doOpen}>
          {icon && <Ic name={icon} size={13} style={{ color: isEmpty ? PH : (o ? TXTSUB : ICON_MUTE), flexShrink: 0 }} />}
          {isEmpty
            ? <span style={{ flex: 1, fontSize: 12, color: PH, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{placeholder}</span>
            : <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <SDot status={value} size={11} />
                <span style={{ fontSize: 12, color: isInactive ? TXTSUB : TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</span>
              </span>}
          <span className="arr" style={{ color: '#94a3b8', flexShrink: 0, display: 'inline-flex' }}><Ic name="ChevronDown" size={12} /></span>
        </div>
      ) : (
        <div className={'st-cell' + (o ? (flip ? ' st-open-up' : ' st-open') : '')} onClick={doOpen}>
          {isEmpty ? <span style={{ flex: 1 }} /> : (
            <>
              <SDot status={value} size={12} />
              <span style={{ fontSize: 12, color: isInactive ? TXTSUB : TXT, flex: 1 }}>{value}</span>
            </>
          )}
          <span className="arr" style={{ color: '#94a3b8' }}><Ic name="ChevronDown" size={12} /></span>
        </div>
      )}
      {o && (
        <div ref={scrollRef} style={{
          position: 'absolute', left: compact ? -10 : 0, right: 0,
          background: '#fff', border: '1px solid #d4d4e8',
          zIndex: 50, maxHeight: 288, overflow: 'auto',
          ...(flip
            ? { bottom: '100%', borderBottom: 'none', borderRadius: '6px 6px 0 0' }
            : { top: '100%', borderTop: 'none', borderRadius: '0 0 6px 6px' }),
        }} onClick={(e) => e.stopPropagation()}>
          {filteredOpts.map((s, idx, arr) => {
            const isNone = s === 'None';
            return (
              <Fragment key={s}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: compact ? '8px 10px' : '9px 10px', cursor: 'pointer', fontSize: 12, color: TXT, transition: 'background .15s', whiteSpace: 'nowrap' }}
                     onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                     onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
                     onClick={() => { onUpdate(isNone ? '' : s); setO(false); }}>
                  {isNone
                    ? <><span style={{ display: 'inline-block', width: 12, height: 12, flexShrink: 0 }} /><span style={{ color: TXTSUB }}>None</span></>
                    : <><SDot status={s} size={12} /><span style={{ color: s === 'Inactive' ? TXTSUB : TXT }}>{s}</span></>}
                </div>
                {idx < arr.length - 1 && <div style={{ height: 1, background: '#e8eaef' }} />}
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── MultiCell ──────────────────────────────────────────────
// Multi-select dropdown with checkboxes. Empty values render blank (no
// "—" placeholder) for visual consistency with Source. The flip logic
// also accounts for the footer height when present, so a flipped
// dropdown doesn't clip its Manage button against the viewport top.
// onManageClick is optional — when provided, the dropdown renders a
// "Manage" footer that calls back to the parent (which opens a manage
// modal). Original used DdManageFooter + ManageListModal; we surface
// the click as a callback to keep this component standalone.
export function MultiCell({
  values, options, onUpdate, onManageClick, width, compact, icon, placeholder,
}: {
  values: string[];
  options: string[];
  onUpdate: (next: string[]) => void;
  onManageClick?: () => void;
  width?: number;
  compact?: boolean;
  icon?: IcName;
  placeholder?: string;
}) {
  const r = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const [flip, setFlip] = useState(false);
  const [maxH, setMaxH] = useState(256);
  const doOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!o && r.current) {
      const rect = r.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const footH = onManageClick ? 35 : 0;
      const doFlip = spaceBelow < 200 && spaceAbove > spaceBelow;
      setFlip(doFlip);
      setMaxH(Math.min(256, (doFlip ? spaceAbove : spaceBelow) - footH - 10));
    }
    setO(!o);
  };
  useEffect(() => {
    if (!o) return;
    const ROW_H = 36;
    const kh = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setO(false); return; }
      const ch = e.key.toLowerCase();
      if (ch.length === 1 && ch >= 'a' && ch <= 'z' && scrollRef.current) {
        const idx = options.findIndex((x) => x.toLowerCase().startsWith(ch));
        if (idx >= 0) scrollRef.current.scrollTop = idx * ROW_H;
      }
    };
    document.addEventListener('keydown', kh);
    return () => document.removeEventListener('keydown', kh);
  }, [o, options, setO]);
  const foot = onManageClick ? (
    <div style={{
      flexShrink: 0,
      borderTop: '1px solid #e8eaef', background: '#f9fafb',
      borderRadius: flip ? '6px 6px 0 0' : '0 0 6px 6px',
      overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px',
        height: compact ? 32 : 34, cursor: 'pointer', fontSize: 12, color: TXTSUB,
      }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = TXTSUB; }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setO(false); onManageClick(); }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
        <span style={{ fontSize: 12, lineHeight: 1 }}>Manage</span>
      </div>
    </div>
  ) : null;
  return (
    <div ref={r} style={{ position: 'relative', ...(compact ? { flex: 1, minWidth: 0 } : { width: width || 130 }), ...(o ? DD_WRAP_OPEN : {}) }}>
      {compact ? (
        // Shrink the clickable cell to its content so only the value (not the
        // full field width) is a hotspot — the rest of the slot stays free for
        // drag-and-drop on the pipeline cards.
        <div className={'st-cell' + (o ? (flip ? ' st-open-up' : ' st-open') : '')} onClick={doOpen} style={{ display: 'inline-flex', width: 'auto', maxWidth: '100%' }}>
          {icon && <Ic name={icon} size={13} style={{ color: values.length ? (o ? TXTSUB : ICON_MUTE) : PH, flexShrink: 0 }} />}
          {values.length > 0
            ? <span style={{ flex: 1, display: 'flex', alignItems: 'baseline', minWidth: 0 }}>
                <span style={{ fontSize: 12, color: TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{values[0]}</span>
                {values.length > 1 && <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, color: '#94a3b8', marginLeft: 4 }}>+{values.length - 1}</span>}
              </span>
            : <span style={{ flex: 1, fontSize: 12, color: PH, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{placeholder}</span>}
          <span className="arr" style={{ color: '#94a3b8', flexShrink: 0, display: 'inline-flex' }}><Ic name="ChevronDown" size={12} /></span>
        </div>
      ) : (
      <div className={'st-cell' + (o ? (flip ? ' st-open-up' : ' st-open') : '')} onClick={doOpen}>
        {values.length > 0
          ? <span style={{ fontSize: 12, color: TXT, flex: 1, overflow: 'hidden', minWidth: 0 }}><FmtMulti items={values} /></span>
          : <span style={{ fontSize: 12, flex: 1, minWidth: 0 }}>{' '}</span>}
        <span className="arr" style={{ color: '#94a3b8' }}><Ic name="ChevronDown" size={12} /></span>
      </div>
      )}
      {o && (
        <div style={{
          position: 'absolute', left: compact ? -10 : 0, right: 0,
          background: '#fff', border: '1px solid #d4d4e8',
          display: 'flex', flexDirection: 'column', zIndex: 50,
          ...(flip
            ? { bottom: '100%', borderBottom: 'none', borderRadius: '6px 6px 0 0' }
            : { top: '100%', borderTop: 'none', borderRadius: '0 0 6px 6px' }),
        }} onClick={(e) => e.stopPropagation()}>
          {flip && foot}
          <div ref={scrollRef} style={{ overflowY: 'auto', maxHeight: maxH }}>
            {options.map((x, idx) => (
              <Fragment key={x}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: compact ? '8px 10px' : '9px 10px', cursor: 'pointer', fontSize: 12, transition: 'background .15s' }}
                     onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                     onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
                     onClick={() => onUpdate(values.includes(x) ? values.filter((v) => v !== x) : [...values, x])}>
                  <div style={{
                    width: 14, height: 14, borderRadius: 3,
                    // Border stays neutral when selected; only the check goes
                    // purple (CHKSVG) — the app's standard checkbox treatment.
                    border: '1.5px solid #cbd5e1',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, background: '#fff',
                  }}>{values.includes(x) && CHKSVG}</div>
                  <span style={{
                    flex: 1,
                    color: values.includes(x) ? TXTNAME : TXT,
                    fontWeight: values.includes(x) ? 600 : 400,
                  }}>{x}</span>
                </div>
                {idx < options.length - 1 && <div style={{ height: 1, background: '#e8eaef' }} />}
              </Fragment>
            ))}
          </div>
          {!flip && foot}
        </div>
      )}
    </div>
  );
}

// ── SourceCell ─────────────────────────────────────────────
// Single-select with "None" sentinel appended (when a value is set,
// so the user can clear). Hidden when value is already empty.
export function SourceCell({
  value, options, onUpdate, onManageClick, width, compact, icon, placeholder,
}: {
  value: string;
  options: string[];
  onUpdate: (v: string) => void;
  onManageClick?: () => void;
  width?: number;
  compact?: boolean;
  icon?: IcName;
  placeholder?: string;
}) {
  const r = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const [flip, setFlip] = useState(false);
  const [maxH, setMaxH] = useState(288);
  const doOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!o && r.current) {
      const rect = r.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const footH = onManageClick ? 35 : 0;
      const doFlip = spaceBelow < 200 && spaceAbove > spaceBelow;
      setFlip(doFlip);
      setMaxH(Math.min(288, (doFlip ? spaceAbove : spaceBelow) - footH - 10));
    }
    setO(!o);
  };
  const filtered = [...options.filter((s) => s !== value), ...(value ? ['None'] : [])];
  useEffect(() => {
    if (!o) return;
    const ROW_H = 36;
    const kh = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setO(false); return; }
      const ch = e.key.toLowerCase();
      if (ch.length === 1 && ch >= 'a' && ch <= 'z' && scrollRef.current) {
        const idx = filtered.findIndex((x) => x.toLowerCase().startsWith(ch));
        if (idx >= 0) scrollRef.current.scrollTop = idx * ROW_H;
      }
    };
    document.addEventListener('keydown', kh);
    return () => document.removeEventListener('keydown', kh);
  }, [o, filtered, setO]);
  const footStyle: CSSProperties = {
    flexShrink: 0,
    borderTop: '1px solid #e8eaef', background: '#f9fafb',
    borderRadius: flip ? '6px 6px 0 0' : '0 0 6px 6px',
    overflow: 'hidden',
  };
  const foot = onManageClick ? (
    <div style={footStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', height: compact ? 32 : 34, cursor: 'pointer', fontSize: 12, color: TXTSUB }}
           onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }}
           onMouseLeave={(e) => { e.currentTarget.style.color = TXTSUB; }}
           onClick={(e) => { e.preventDefault(); e.stopPropagation(); setO(false); onManageClick(); }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
        <span style={{ fontSize: 12, lineHeight: 1 }}>Manage</span>
      </div>
    </div>
  ) : null;
  return (
    <div ref={r} style={{ position: 'relative', ...(compact ? { flex: 1, minWidth: 0 } : { width: width || 140 }), ...(o ? DD_WRAP_OPEN : {}) }}>
      {compact ? (
        // Shrink the clickable cell to its content (see MultiCell note above).
        <div className={'st-cell' + (o ? (flip ? ' st-open-up' : ' st-open') : '')} onClick={doOpen} style={{ display: 'inline-flex', width: 'auto', maxWidth: '100%' }}>
          {icon && <Ic name={icon} size={12} style={{ color: value ? (o ? TXTSUB : ICON_MUTE) : PH, flexShrink: 0 }} />}
          {value
            ? <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</span>
            : <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: PH, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{placeholder}</span>}
          <span className="arr" style={{ color: '#94a3b8', flexShrink: 0, display: 'inline-flex' }}><Ic name="ChevronDown" size={12} /></span>
        </div>
      ) : (
        <div className={'st-cell' + (o ? (flip ? ' st-open-up' : ' st-open') : '')} onClick={doOpen}>
          <span style={{ fontSize: 12, color: TXT, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
          <span className="arr" style={{ color: '#94a3b8', flexShrink: 0, display: 'inline-flex' }}><Ic name="ChevronDown" size={12} /></span>
        </div>
      )}
      {o && (
        <div style={{
          position: 'absolute', left: compact ? -10 : 0, right: 0,
          background: '#fff', border: '1px solid #d4d4e8',
          display: 'flex', flexDirection: 'column', zIndex: 50,
          ...(flip
            ? { bottom: '100%', borderBottom: 'none', borderRadius: '6px 6px 0 0' }
            : { top: '100%', borderTop: 'none', borderRadius: '0 0 6px 6px' }),
        }} onClick={(e) => e.stopPropagation()}>
          {flip && foot}
          <div ref={scrollRef} style={{ overflowY: 'auto', maxHeight: maxH }}>
            {filtered.map((s, idx) => {
              const isNone = s === 'None';
              return (
                <Fragment key={s}>
                  <div style={{ display: 'flex', alignItems: 'center', padding: compact ? '8px 10px' : '9px 10px', fontSize: 12, cursor: 'pointer', transition: 'background .15s' }}
                       onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                       onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
                       onClick={() => { onUpdate(isNone ? '' : s); setO(false); }}>
                    <span style={{ color: isNone ? TXTSUB : TXT }}>{s}</span>
                  </div>
                  {idx < filtered.length - 1 && <div style={{ height: 1, background: '#e8eaef' }} />}
                </Fragment>
              );
            })}
          </div>
          {!flip && foot}
        </div>
      )}
    </div>
  );
}
