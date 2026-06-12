"use client";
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

import { useRef, useState, useEffect, useMemo } from 'react';
import { Ic, type IcName } from './Ic';
import { useDrop } from '@/lib/crm/useDrop';
import SDot from './SDot';
import { FmtMulti } from './cells';
import { TXT, TXTSUB, TXTNAME, STATUSES, ACTIVE_STATUSES } from '@/lib/crm/constants';

const CHKSVG = (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" strokeWidth="3" style={{ stroke: 'var(--primary)' }}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const STATUSES_FILTER = [...STATUSES];
const ACTIVE_SET = ACTIVE_STATUSES as readonly string[];

export function StatusFilter({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const r = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const [xHov, setXHov] = useState(false);
  const tog = (s: string) => onChange(selected.includes(s) ? selected.filter((x) => x !== s) : [...selected, s]);
  // "Active Clients" = exactly the 4 active stages. Picking it sets that set;
  // when the selection is exactly those 4, the field reads "Active Clients".
  const isActiveClients = selected.length === ACTIVE_SET.length && ACTIVE_SET.every((s) => selected.includes(s));
  const pickActive = () => onChange([...ACTIVE_SET]);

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
          <Ic name="Signal" size={15} style={{ color: 'var(--icon-indigo)' }} />
          {selected.length > 0 ? (
            <span style={{ fontSize: 12, color: TXT, overflow: 'hidden', flex: 1, minWidth: 0 }}>
              {isActiveClients ? 'Active Clients' : <FmtMulti items={selected} />}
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
            {/* Quick preset: one click selects the four active stages. */}
            <div className="fopt" onClick={pickActive} style={{ borderBottom: '1px solid #e8eaef' }}>
              <div className="fchk">{isActiveClients && CHKSVG}</div>
              <Ic name="TabUser" size={12} style={{ color: 'var(--icon-indigo)', flexShrink: 0 }} />
              <span style={{ color: isActiveClients ? TXTNAME : TXT, fontWeight: isActiveClients ? 600 : 500 }}>Active Clients</span>
            </div>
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
                  <span style={{ color: selected.includes(s) ? TXTNAME : TXT, fontWeight: selected.includes(s) ? 600 : 400 }}>{s}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function MultiFilter({ label, icon, options, selected, onChange }: {
  label: string;
  icon?: IcName;  // restores the original's intent: it passes UserType/Tag/Globe at the call sites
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
          {icon && <Ic name={icon} size={15} style={{ color: 'var(--icon-indigo)' }} />}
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

// SearchBox — left-most element of the filter bar. PORTED VERBATIM from
// crm/js/filters.jsx (lines 36-46): typeahead "suggest" popup that walks
// each contact AND its sub-people (c.people) so secondary household / group
// members are discoverable by search — not just the primary. Each result is
// tagged matchType 'primary' | 'secondary'; the parent's onSelect decides what
// to do (the Contacts page opens the inline group popup focused on a matched
// secondary person). Min 3 chars; first 8 matches shown.
//
// Backward-compatible: when `contacts`/`onSelect` are omitted the box behaves
// as a plain filter input (no suggest menu), so callers that only need the
// search string keep working.
const STAR_S = (
  <svg width="14" height="14" viewBox="0 0 24 24" stroke="none" style={{ fill: 'var(--brand-gold)', flexShrink: 0 }}>
    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
  </svg>
);

function HlText({ text, query }: { text: string; query: string }) {
  if (!query || !text) return <span>{text}</span>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <span style={{ fontWeight: 400 }}>{text}</span>;
  return (
    <span style={{ fontWeight: 400 }}>
      {text.slice(0, idx)}
      <strong style={{ fontWeight: 700 }}>{text.slice(idx, idx + query.length)}</strong>
      {text.slice(idx + query.length)}
    </span>
  );
}

export type SbPerson = { id: string; name?: string; company?: string; role?: string; phone1?: string; phone1Type?: string };
export type SbContact = { id: string; name: string; company?: string; displayAs?: string; email?: string; people?: SbPerson[] };
export type SearchResult = {
  id: string;
  contact: SbContact;
  matchType: 'primary' | 'secondary';
  matchedName: string;
  contextLine: string;
  isPrimary: boolean;
  person?: SbPerson;
};

export function SearchBox({ search, setSearch, contacts, onSelect }: {
  search: string;
  setSearch: (v: string) => void;
  contacts?: SbContact[];
  onSelect?: (contact: SbContact, result: SearchResult) => void;
}) {
  const r = useRef<HTMLDivElement | null>(null);
  const [f, setF] = useDrop(r);
  const MIN_CHARS = 3;
  const list = contacts || [];

  const sg = useMemo<SearchResult[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q || q.length < MIN_CHARS || !f) return [];
    const results: SearchResult[] = [];
    const isCompany = (c: SbContact) => c.displayAs === 'company';
    list.forEach((c) => {
      const people = c.people && c.people.length ? c.people : null;
      const primary = people ? people.find((p) => p.role === 'Primary') : null;
      const companyDisplay = isCompany(c);
      if (people) {
        let primaryMatched = false;
        people.forEach((p) => {
          const nm = (p.name || '').toLowerCase();
          const co2 = (p.company || '').toLowerCase();
          if (nm.includes(q) || co2.includes(q)) {
            const isP = p.role === 'Primary';
            if (isP) primaryMatched = true;
            if (isP && companyDisplay && p.company) {
              results.push({ id: c.id + '-' + p.id, contact: c, matchType: 'primary', matchedName: p.company, contextLine: p.name || '', isPrimary: true });
            } else {
              results.push({ id: c.id + '-' + p.id, contact: c, matchType: isP ? 'primary' : 'secondary', matchedName: p.name || 'Unnamed', contextLine: isP ? (p.company || '') : (primary ? (primary.name || '') : c.name), isPrimary: isP, person: p });
            }
          }
        });
        if (!primaryMatched && (c.company || '').toLowerCase().includes(q)) {
          if (companyDisplay) {
            results.push({ id: c.id + '-co', contact: c, matchType: 'primary', matchedName: c.company || '', contextLine: primary ? (primary.name || '') : c.name, isPrimary: true });
          } else if (primary) {
            results.push({ id: c.id + '-' + primary.id, contact: c, matchType: 'primary', matchedName: primary.name || 'Unnamed', contextLine: c.company || '', isPrimary: true });
          }
        }
      } else {
        const nm = c.name.toLowerCase();
        const co = (c.company || '').toLowerCase();
        if (nm.includes(q) || co.includes(q)) {
          if (companyDisplay && c.company) {
            results.push({ id: c.id + '-p', contact: c, matchType: 'primary', matchedName: c.company, contextLine: c.name, isPrimary: true });
          } else {
            results.push({ id: c.id + '-p', contact: c, matchType: 'primary', matchedName: c.name, contextLine: c.company || '', isPrimary: true });
          }
        }
      }
    });
    return results.slice(0, 8);
  }, [search, list, f]);

  const sh = f && search.trim().length >= MIN_CHARS && sg.length > 0;
  const q = search.trim();
  const [foc, setFoc] = useState(false);

  return (
    <div className="sw" ref={r}>
      <div className={'sb' + (sh ? ' sopen' : '')}>
        <Ic name="Search" size={16} />
        <input
          placeholder={foc ? '' : 'Name or Company'}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onFocus={() => { setFoc(true); setF(true); }}
          onBlur={() => setFoc(false)}
          onKeyDown={(e) => { if (e.key === 'Enter') { setF(false); (e.target as HTMLInputElement).blur(); } }}
        />
        {search && (
          <span className="fclear" onClick={() => { setSearch(''); setF(false); }}>
            <Ic name="X" size={14} />
          </span>
        )}
      </div>
      {sh && (
        <div className="smenu">
          {sg.map((r2) => (
            <div key={r2.id} className="sitem" onClick={() => { if (onSelect) { onSelect(r2.contact, r2); setF(false); } else { setSearch(r2.matchedName); setF(false); } }}>
              <div style={{ width: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {r2.matchType === 'primary' ? STAR_S : <Ic name="Link" size={12} style={{ color: '#94a3b8' }} />}
              </div>
              <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                <div style={{ color: TXTNAME, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <HlText text={r2.matchedName} query={q} />
                </div>
                {r2.contextLine && (
                  <div style={{ fontSize: 10, color: TXTSUB, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1, lineHeight: 1.3 }}>{r2.contextLine}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
