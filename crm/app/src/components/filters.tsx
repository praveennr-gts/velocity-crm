// Filter dropdowns — PORTED from crm/js/filters.jsx.
//
// What's preserved verbatim from the original:
//  • .fdd / .ftrig / .fmenu / .fopt / .fchk class wiring — same CSS
//    classes the original uses (defined in global.css).
//  • Drop-down close-on-outside + Escape behavior via useDrop().
//  • Keyboard "type to scroll" — A-Z keys scroll the menu to the
//    first option starting with that letter. Same ROW_H math.
//  • Hover-to-reveal X clear icon (fclear-swap) when a selection
//    is non-empty.
//  • Down chevron rotates 180° when the dropdown is open.
//  • "None" sentinel — both StatusFilter and MultiFilter include a
//    "None" row that filters to contacts with the corresponding
//    field empty. StatusFilter dims the None row, MultiFilter
//    just lists it last.
//
// The components are intentionally untyped on selected / onChange so
// they work for the union of (status string), (type string), (tag
// string), (source string) — all just string[].

import { useRef, useState, useEffect } from 'react';
import { Ic } from './Ic';
import { useDrop } from '../lib/useDrop';
import SDot from './SDot';
import { FmtMulti } from './cells';
import { TXT, TXTSUB, TXTNAME, STATUSES } from '../lib/constants';

const CHKSVG = (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const STATUSES_FILTER = [...STATUSES];

export function StatusFilter({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const r = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const [xHov, setXHov] = useState(false);
  const tog = (s: string) => onChange(selected.includes(s) ? selected.filter((x) => x !== s) : [...selected, s]);

  useEffect(() => {
    if (!o) return;
    const ROW_H = 36;
    const kh = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setO(false); return; }
      const ch = e.key.toLowerCase();
      if (ch.length === 1 && ch >= 'a' && ch <= 'z' && scrollRef.current) {
        const idx = STATUSES_FILTER.findIndex((x) => x.toLowerCase().startsWith(ch));
        if (idx >= 0) scrollRef.current.scrollTop = idx * ROW_H;
      }
    };
    document.addEventListener('keydown', kh);
    return () => document.removeEventListener('keydown', kh);
  }, [o, setO]);

  return (
    <div className="fdd" ref={r}>
      <div className={'ftrig' + (o ? ' open' : '')} onClick={() => setO(!o)} onMouseEnter={() => setXHov(true)} onMouseLeave={() => setXHov(false)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          <Ic name="Signal" size={15} style={{ color: '#818cf8' }} />
          {selected.length > 0 ? (
            <span style={{ fontSize: 12, color: TXT, overflow: 'hidden', flex: 1, minWidth: 0 }}>
              <FmtMulti items={selected} />
            </span>
          ) : (
            <span style={{ color: '#94a3b8', fontSize: 13 }}>Status</span>
          )}
        </div>
        {selected.length > 0 && xHov ? (
          <span className="fclear-swap" onClick={(e) => { e.stopPropagation(); onChange([]); }}>
            <Ic name="X" size={14} />
          </span>
        ) : (
          <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : undefined, display: 'flex' }}>
            <Ic name="ChevronDown" size={15} />
          </span>
        )}
      </div>
      {o && (
        <div className="fmenu">
          <div className="fmenu-scroll" ref={scrollRef}>
            {STATUSES_FILTER.map((s) => {
              const isNone = s === 'None';
              return (
                <div key={s} className="fopt" onClick={() => tog(s)}>
                  <div className="fchk">{selected.includes(s) && CHKSVG}</div>
                  {isNone ? (
                    <span style={{ display: 'inline-block', width: 12, height: 12, flexShrink: 0 }} />
                  ) : (
                    <SDot status={s} size={12} />
                  )}
                  <span style={{ color: selected.includes(s) ? TXTNAME : (isNone ? TXTSUB : TXT), fontWeight: selected.includes(s) ? 600 : 400 }}>{s}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function MultiFilter({ label, options, selected, onChange }: {
  label: string;
  icon?: string;  // legacy passes an icon name; the original never used it inside the JSX, so we accept and ignore
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const r = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const [xHov, setXHov] = useState(false);
  const tog = (v: string) => onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  const allOpts = [...options, 'None'];

  useEffect(() => {
    if (!o) return;
    const ROW_H = 36;
    const kh = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setO(false); return; }
      const ch = e.key.toLowerCase();
      if (ch.length === 1 && ch >= 'a' && ch <= 'z' && scrollRef.current) {
        const idx = allOpts.findIndex((x) => x.toLowerCase().startsWith(ch));
        if (idx >= 0) scrollRef.current.scrollTop = idx * ROW_H;
      }
    };
    document.addEventListener('keydown', kh);
    return () => document.removeEventListener('keydown', kh);
  }, [o, allOpts, setO]);

  return (
    <div className="fdd" ref={r}>
      <div className={'ftrig' + (o ? ' open' : '')} onClick={() => setO(!o)} onMouseEnter={() => setXHov(true)} onMouseLeave={() => setXHov(false)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          {selected.length > 0 ? (
            <span style={{ fontSize: 12, color: TXT, overflow: 'hidden', flex: 1, minWidth: 0 }}>
              <FmtMulti items={selected} />
            </span>
          ) : (
            <span style={{ color: '#94a3b8', fontSize: 13 }}>{label}</span>
          )}
        </div>
        {selected.length > 0 && xHov ? (
          <span className="fclear-swap" onClick={(e) => { e.stopPropagation(); onChange([]); }}>
            <Ic name="X" size={14} />
          </span>
        ) : (
          <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : undefined, display: 'flex' }}>
            <Ic name="ChevronDown" size={15} />
          </span>
        )}
      </div>
      {o && (
        <div className="fmenu">
          <div className="fmenu-scroll" ref={scrollRef}>
            {allOpts.map((x) => (
              <div key={x} className="fopt" onClick={() => tog(x)}>
                <div className="fchk">{selected.includes(x) && CHKSVG}</div>
                <span style={{ color: selected.includes(x) ? TXTNAME : TXT, fontWeight: selected.includes(x) ? 600 : 400 }}>{x}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// SearchBox — left-most element of the filter bar. Triggers the
// parent's `search` state which then filters the contacts list. Less
// elaborate than the original's typeahead suggest popup; that's
// covered by a second-pass commit when the typeahead is needed.
export function SearchBox({ search, setSearch }: { search: string; setSearch: (v: string) => void }) {
  return (
    <div className="sw">
      <div className="sb">
        <Ic name="Search" size={16} />
        <input placeholder="Name or Company" value={search} onChange={(e) => setSearch(e.target.value)} />
        {search && (
          <span className="fclear" onClick={() => setSearch('')}>
            <Ic name="X" size={14} />
          </span>
        )}
      </div>
    </div>
  );
}
