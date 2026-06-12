"use client";
// cfShared — shared contact-form/move helpers ported verbatim from
// crm/js/contact-form.jsx:
//   • CF_STAR     — gold star glyph used to mark Primary people
//   • CfHlText    — highlights the matched query substring in a result
//   • CfLinkSearch — the "Add to / Join Contact" search dropdown that
//                    walks people[] and matches name/phone/company.
// Reused by MoveContactModal and the ContactForm edit modal so the
// search behaves identically everywhere.

import { useMemo, useRef, useState } from 'react';
import { Ic } from '../Ic';
import { useDrop } from '@/lib/crm/useDrop';
import { TXT, TXTNAME, TXTSUB } from '@/lib/crm/constants';

export const CF_STAR = (
  <svg width="14" height="14" viewBox="0 0 24 24" stroke="none" style={{ fill: 'var(--brand-gold)' }}>
    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
  </svg>
);

export function CfHlText({ text, query }: { text?: string; query?: string }) {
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

export interface CfPerson {
  id: string;
  name?: string;
  company?: string;
  phone1?: string;
  phone2?: string;
  role?: string;
}
export interface CfContact {
  id: string;
  name?: string;
  company?: string;
  displayAs?: string;
  phone1?: string;
  phone2?: string;
  people?: CfPerson[];
}
export interface CfResult {
  id: string;
  contact: CfContact;
  matchType: 'primary' | 'secondary';
  matchedName: string;
  contextLine: string;
  isPrimary: boolean;
  person?: CfPerson;
}

export function CfLinkSearch({
  contacts, onSelect, linkContact, onClear,
}: {
  contacts: CfContact[];
  onSelect: (c: CfContact, r: CfResult) => void;
  linkContact: CfContact | null;
  onClear: () => void;
}) {
  const r = useRef<HTMLDivElement | null>(null);
  const [q, setQ] = useState('');
  const [o, setO] = useDrop(r);
  const [foc, setFoc] = useState(false);
  const results = useMemo<CfResult[]>(() => {
    const s = q.trim().toLowerCase();
    if (!s || s.length < 2 || !o) return [];
    const out: CfResult[] = [];
    const isCompany = (c: CfContact) => c.displayAs === 'company';
    contacts.forEach((c) => {
      const people = c.people && c.people.length ? c.people : null;
      const primary = people ? people.find((p) => p.role === 'Primary') : null;
      const companyDisplay = isCompany(c);
      if (people) {
        let primaryMatched = false;
        people.forEach((p) => {
          const nm = (p.name || '').toLowerCase();
          const ph = p.phone1 || '';
          const ph2 = p.phone2 || '';
          const co2 = (p.company || '').toLowerCase();
          if (nm.includes(s) || ph.includes(q.trim()) || ph2.includes(q.trim()) || co2.includes(s)) {
            const isP = p.role === 'Primary';
            if (isP) primaryMatched = true;
            if (isP && companyDisplay && p.company) {
              out.push({ id: c.id + '-' + p.id, contact: c, matchType: 'primary', matchedName: p.company, contextLine: p.name || '', isPrimary: true });
            } else {
              out.push({ id: c.id + '-' + p.id, contact: c, matchType: isP ? 'primary' : 'secondary', matchedName: p.name || 'Unnamed', contextLine: isP ? (p.company || '') : (primary ? (primary.name || '') : (c.name || '')), isPrimary: isP, person: p });
            }
          }
        });
        if (!primaryMatched && (c.company || '').toLowerCase().includes(s)) {
          if (companyDisplay) {
            out.push({ id: c.id + '-co', contact: c, matchType: 'primary', matchedName: c.company || '', contextLine: primary ? (primary.name || '') : (c.name || ''), isPrimary: true });
          } else if (primary) {
            out.push({ id: c.id + '-' + primary.id, contact: c, matchType: 'primary', matchedName: primary.name || 'Unnamed', contextLine: c.company || '', isPrimary: true });
          }
        }
      } else {
        const nm = (c.name || '').toLowerCase();
        const co = (c.company || '').toLowerCase();
        if (nm.includes(s) || (c.phone1 || '').includes(q.trim()) || (c.phone2 || '').includes(q.trim()) || co.includes(s)) {
          if (companyDisplay && c.company) {
            out.push({ id: c.id + '-p', contact: c, matchType: 'primary', matchedName: c.company, contextLine: c.name || '', isPrimary: true });
          } else {
            out.push({ id: c.id + '-p', contact: c, matchType: 'primary', matchedName: c.name || 'Unnamed', contextLine: c.company || '', isPrimary: true });
          }
        }
      }
    });
    return out.slice(0, 8);
  }, [q, contacts, o]);
  const sh = o && q.trim().length >= 2 && results.length > 0;
  if (linkContact) {
    return (
      <div className="fdd" style={{ flex: 1, minWidth: 0 }}>
        <div className="ftrig" style={{ gap: 8 }}>
          <Ic name="Search" size={15} style={{ color: 'var(--icon-indigo)', flexShrink: 0 }} />
          <span style={{ fontSize: 12, color: TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>{linkContact.name}</span>
          <span className="fclear" onClick={(e) => { e.stopPropagation(); onClear(); }}><Ic name="X" size={14} /></span>
        </div>
      </div>
    );
  }
  return (
    <div className="fdd" ref={r} style={{ flex: 1, minWidth: 0 }}>
      <div className={'ftrig' + (sh ? ' open' : '')} style={{ cursor: 'text' }} onClick={() => setO(true)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          <Ic name="Search" size={15} style={{ color: 'var(--icon-indigo)' }} />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setO(true); }}
            placeholder={foc ? '' : 'Add to Contact'}
            style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 12, color: '#334155', flex: 1, minWidth: 0, padding: 0, fontFamily: "'Open Sans',sans-serif" }}
            onFocus={() => { setFoc(true); setO(true); }}
            onBlur={() => setFoc(false)}
            onKeyDown={(e) => { if (e.key === 'Enter') { setO(false); (e.target as HTMLInputElement).blur(); } }}
          />
          {q && <span className="fclear" onClick={(e) => { e.stopPropagation(); setQ(''); setO(false); }}><Ic name="X" size={14} /></span>}
        </div>
      </div>
      {sh && (
        <div className="fmenu" style={{ maxHeight: 290 }}>
          {results.map((r2) => (
            <div
              key={r2.id}
              className="sitem"
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', cursor: 'pointer', borderBottom: '1px solid #f0f0f4' }}
              onClick={() => { onSelect(r2.contact, r2); setQ(''); setO(false); }}
              onMouseEnter={(e) => (e.currentTarget.style.background = '#f5f3ff')}
              onMouseLeave={(e) => (e.currentTarget.style.background = '')}
            >
              <div style={{ width: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {r2.matchType === 'primary' ? CF_STAR : <Ic name="Link" size={12} style={{ color: '#94a3b8' }} />}
              </div>
              <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                <div style={{ color: TXTNAME, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <CfHlText text={r2.matchedName} query={q.trim()} />
                </div>
                {r2.contextLine && <div style={{ fontSize: 10, color: TXTSUB, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1, lineHeight: 1.3 }}>{r2.contextLine}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
