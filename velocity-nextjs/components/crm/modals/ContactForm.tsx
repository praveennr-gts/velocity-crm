"use client";
// ContactForm — verbatim port of crm/js/contact-form.jsx (lines 330-665)
// plus its inline field helpers (CfRow, CfTextField, CfDropField,
// CfFilter, social/phone/birthday helpers, validators). Markup, inline
// styles, and behavior copied as-is; only converted to TS + ES imports.
//
// Save payload (matches the original doSave):
//   {action:'create', person, status, types, tags, source, displayAs}
//   {action:'update', contactId, personId, person, peopleUpdates, status, types, tags, source, displayAs}
//   {action:'link',   linkContactId, person, role, status, types, tags, source}
//   MoveResult  (from MoveContactModal)  — makeStandalone / moveToContact
//   DeleteResult (from DeleteContactModal) — deleteContact / deletePerson / transferPrimary

import { useState, useRef, useEffect, useMemo, Fragment, type CSSProperties, type ReactNode } from 'react';
import { Ic } from '../Ic';
import Tip from '../Tip';
import SDot from '@/components/crm/SDot';
import { FmtMulti } from '../cells';
import { useDrop } from '@/lib/crm/useDrop';
import { TXT, TXTSUB, TXTNAME, STATUSES, TYPES } from '@/lib/crm/constants';
import { CF_STAR, CfLinkSearch, type CfContact } from './cfShared';
import ManageListModal from './ManageListModal';
import ConfirmModal from './ConfirmModal';
import MoveContactModal, { type MoveResult, type MoveContactPerson } from './MoveContactModal';
import DeleteContactModal, { type DeleteResult, type DcContact, type DcPerson } from './DeleteContactModal';
import type { ContactRow } from '../dashboard/ScheduleSection';

// Global last-mousedown tracker — used by CfTextField autoWidth blur logic
// to decide whether a blur landed inside the same field row (keep pending)
// or outside (commit).
let _lastMD: EventTarget | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('mousedown', (e) => { _lastMD = e.target; }, true);
}
// Last-used country, mirrored from localStorage. Auto-populates the Country
// field the first time a user starts entering an address.
let cfLastCountry = '';

// Must stay in sync with PERSON_ROLES in crm/api/src/routes/people.ts
const CF_RELATIONSHIPS = ['Primary', 'Spouse', 'Partner', 'Co-Signer', 'Attorney', 'Family Member', 'Friend', 'Other'];
const CF_COUNTRIES = ['United States', 'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda', 'Argentina', 'Armenia', 'Australia', 'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain', 'Bangladesh', 'Barbados', 'Belarus', 'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia', 'Bosnia and Herzegovina', 'Botswana', 'Brazil', 'Brunei', 'Bulgaria', 'Burkina Faso', 'Burundi', 'Cabo Verde', 'Cambodia', 'Cameroon', 'Canada', 'Central African Republic', 'Chad', 'Chile', 'China', 'Colombia', 'Comoros', 'Congo', 'Costa Rica', 'Croatia', 'Cuba', 'Cyprus', 'Czech Republic', 'Denmark', 'Djibouti', 'Dominica', 'Dominican Republic', 'Ecuador', 'Egypt', 'El Salvador', 'Equatorial Guinea', 'Eritrea', 'Estonia', 'Eswatini', 'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon', 'Gambia', 'Georgia', 'Germany', 'Ghana', 'Greece', 'Grenada', 'Guatemala', 'Guinea', 'Guinea-Bissau', 'Guyana', 'Haiti', 'Honduras', 'Hungary', 'Iceland', 'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Ivory Coast', 'Jamaica', 'Japan', 'Jordan', 'Kazakhstan', 'Kenya', 'Kiribati', 'Kosovo', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia', 'Libya', 'Liechtenstein', 'Lithuania', 'Luxembourg', 'Madagascar', 'Malawi', 'Malaysia', 'Maldives', 'Mali', 'Malta', 'Marshall Islands', 'Mauritania', 'Mauritius', 'Mexico', 'Micronesia', 'Moldova', 'Monaco', 'Mongolia', 'Montenegro', 'Morocco', 'Mozambique', 'Myanmar', 'Namibia', 'Nauru', 'Nepal', 'Netherlands', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'North Korea', 'North Macedonia', 'Norway', 'Oman', 'Pakistan', 'Palau', 'Palestine', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Poland', 'Portugal', 'Puerto Rico', 'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis', 'Saint Lucia', 'Saint Vincent and the Grenadines', 'Samoa', 'San Marino', 'Sao Tome and Principe', 'Saudi Arabia', 'Senegal', 'Serbia', 'Seychelles', 'Sierra Leone', 'Singapore', 'Slovakia', 'Slovenia', 'Solomon Islands', 'Somalia', 'South Africa', 'South Korea', 'South Sudan', 'Spain', 'Sri Lanka', 'Sudan', 'Suriname', 'Sweden', 'Switzerland', 'Syria', 'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Tonga', 'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', 'Tuvalu', 'Uganda', 'Ukraine', 'United Arab Emirates', 'United Kingdom', 'Uruguay', 'U.S. Virgin Islands', 'Uzbekistan', 'Vanuatu', 'Vatican City', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe'];

// Phone formatter — ported verbatim from crm/js/detail-page.jsx (line 9).
function fmtPhone(v: string): string {
  if (!v) return v;
  const d = v.replace(/\D/g, '');
  if (d.length === 10) return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
  if (d.length === 11 && d[0] === '1') return '+1 (' + d.slice(1, 4) + ') ' + d.slice(4, 7) + '-' + d.slice(7);
  return v;
}

interface CfCommitRef { commit?: (blur?: boolean) => void; cancel?: () => void; getCurrentValue?: () => string | undefined; _done?: boolean; }

// ── Shared field components (matching detail-page.jsx) ──────

function CfRow({ lbl, children, onActive }: { lbl: string; children: ReactNode; onActive?: (v: boolean) => void }) {
  const [active, setActive] = useState(false); const blurT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setA = (v: boolean) => { setActive(v); if (onActive) onActive(v); };
  const onF = () => { if (blurT.current) clearTimeout(blurT.current); setA(true); };
  const onB = () => { if (blurT.current) clearTimeout(blurT.current); blurT.current = setTimeout(() => setA(false), 150); };
  return <div className={'dp-frow' + (active ? ' row-active' : '')} style={{ flex: 1, minWidth: 0 }} onFocus={onF} onBlur={onB}>
    <div className="dp-flbl">{lbl}</div>{children}
  </div>;
}

function CfTextField({ value, onChange, displayFmt, editFmt, parseFmt, liveFmt, hideCheck, autoWidth, placeholder, commitRef, validate, onInvalid }: {
  value: string; onChange: (v: string) => void;
  displayFmt?: (v: string) => string; editFmt?: (v: string) => string; parseFmt?: (v: string) => string; liveFmt?: (v: string) => string;
  hideCheck?: boolean; autoWidth?: boolean; placeholder?: string; commitRef?: React.MutableRefObject<CfCommitRef>;
  validate?: (v: string) => boolean; onInvalid?: (b: boolean) => void;
}) {
  const [ed, setEd] = useState(false); const [v, setV] = useState(editFmt && value ? editFmt(value) : (value ?? '')); const iRef = useRef<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<string | null>(null); const skipBlur = useRef(false);
  const awRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (pending === null) setV(editFmt && value ? editFmt(value) : (value ?? '')); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ed && iRef.current) { iRef.current.focus(); } }, [ed]);
  const commit = (blur?: boolean) => { if (validate && !validate(v)) { if (onInvalid) onInvalid(true); if (iRef.current) setTimeout(() => { if (iRef.current) iRef.current.focus(); }, 0); return; } if (onInvalid) onInvalid(false); skipBlur.current = true; if (blur && iRef.current) iRef.current.blur(); setEd(false); setPending(null); const raw = parseFmt ? parseFmt(v) : v; if (raw !== value) onChange(raw); };
  const cancel = () => { if (onInvalid) onInvalid(false); skipBlur.current = true; setV(editFmt && value ? editFmt(value) : value); setPending(null); setEd(false); if (iRef.current) iRef.current.blur(); };
  const onInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nv = liveFmt ? liveFmt(e.target.value) : e.target.value;
    setV(nv);
    if (validate && onInvalid && validate(nv)) onInvalid(false);
  };
  const shown = displayFmt && value ? displayFmt(value) : value;
  useEffect(() => { if (commitRef) { commitRef.current = { commit: () => { if (pending !== null) { const raw = parseFmt ? parseFmt(pending) : pending; if (raw !== value) onChange(raw); setPending(null); commitRef.current._done = true; } }, cancel: () => { if (commitRef.current._done) { delete commitRef.current._done; return; } setPending(null); setV(editFmt && value ? editFmt(value) : value); setEd(false); },
    getCurrentValue: () => {
      if (pending !== null) return parseFmt ? parseFmt(pending) : pending;
      if (ed) return parseFmt ? parseFmt(v) : v;
      return value;
    } }; } }, [pending, value, v, ed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (autoWidth) { const hasPending = pending !== null && !ed; const displayVal = hasPending ? (pending || placeholder || ' ') : (shown || placeholder || ' '); const displayColor = hasPending && !pending ? '#cbd5e1' : (hasPending || value ? '#64748b' : '#cbd5e1'); return <div ref={awRef} className={'dp-fval dp-fval-aw' + (ed ? ' is-editing' : '')} style={{ flex: 'none', position: 'relative' }} tabIndex={ed ? -1 : 0} onFocus={() => { if (!ed) { if (pending !== null) setV(pending); setEd(true); } }} onClick={() => { if (!ed) { if (pending !== null) setV(pending); setEd(true); } }}>
    <span style={{ color: displayColor, visibility: ed ? 'hidden' : 'visible', whiteSpace: 'pre' }}>{ed ? (v || placeholder || ' ') : displayVal}</span>
    {ed ? <input ref={iRef} value={v} onChange={onInput} placeholder={placeholder || ''} onBlur={(e) => { if (skipBlur.current) { skipBlur.current = false; return; } if ((e.target as HTMLInputElement).dataset.commit) { delete (e.target as HTMLInputElement).dataset.commit; commit(); return; } const row = awRef.current && awRef.current.closest('.dp-frow'); if (row && _lastMD && row.contains(_lastMD as Node) && !awRef.current!.contains(_lastMD as Node)) { setPending(v); setEd(false); } else commit(); }} onKeyDown={(e) => { if (e.key === 'Tab' && validate && !validate(v)) { e.preventDefault(); if (onInvalid) onInvalid(true); return; } if (e.key === 'Enter') { (e.target as HTMLInputElement).dataset.commit = '1'; commit(true); } if (e.key === 'Escape') cancel(); }} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', boxSizing: 'border-box', padding: 'inherit', fontSize: 'inherit', fontFamily: 'inherit' }} />
      : null}
  </div>; }
  return <div className={'dp-fval' + (ed ? ' is-editing' : '')} style={{ position: 'relative' }} tabIndex={ed ? -1 : 0} onFocus={() => !ed && setEd(true)} onClick={() => !ed && setEd(true)}>
    <span style={{ color: ed ? 'transparent' : (value ? '#64748b' : '#cbd5e1'), transition: 'color .08s' }}>{ed ? (v || ' ') : (shown || placeholder || '')}</span>
    {!ed && value && !hideCheck && <div className="dp-clear-x" style={{ position: 'absolute', right: -6, top: 0, bottom: 0, display: 'flex', alignItems: 'center', zIndex: 3 }}><span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'color .12s', padding: 6, color: '#b0b8c8' }} onMouseDown={(e) => e.preventDefault()} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--danger)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={(e) => { e.stopPropagation(); onChange(''); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg></span></div>}
    {ed ? <><input ref={iRef} value={v} onChange={onInput} onBlur={() => commit()} onKeyDown={(e) => { if (e.key === 'Tab' && validate && !validate(v)) { e.preventDefault(); if (onInvalid) onInvalid(true); return; } if (e.key === 'Enter') commit(true); if (e.key === 'Escape') cancel(); }} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', boxSizing: 'border-box', padding: 'inherit', fontSize: 'inherit' }} />{!hideCheck && v && <div className="dp-chk-wrap" style={{ position: 'absolute', right: -6, top: 0, bottom: 0, display: 'flex', alignItems: 'center', zIndex: 3 }}><span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'color .12s', padding: 6, color: '#b0b8c8' }} onMouseDown={(e) => e.preventDefault()} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--danger)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={(e) => { e.stopPropagation(); skipBlur.current = true; setV(''); setPending(null); if (value) onChange(''); if (iRef.current) iRef.current.focus(); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg></span></div>}</>
      : null}
  </div>;
}

function CfDropField({ value, options, onChange, placeholder }: { value: string; options: string[]; onChange: (v: string) => void; placeholder?: string }) {
  const r = useRef<HTMLDivElement | null>(null); const menuRef = useRef<HTMLDivElement | null>(null); const [hov, setHov] = useState(false); const [dd, setDd] = useState<'up' | 'down' | null>(null);
  const sorted = options.filter((x) => x !== 'None' && x !== value).sort((a, b) => { if (a === 'United States') return -1; if (b === 'United States') return 1; return a.localeCompare(b); });
  const allOpts = ['None', ...sorted];
  const empty = !value; const hint = placeholder || 'Select'; const VISIBLE = 8; const ROW_H = 34;
  const menuH = Math.min(allOpts.length, VISIBLE) * ROW_H; const open = !!dd;
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => { if (r.current && !r.current.contains(e.target as Node)) setDd(null); }; const kh = (e: KeyboardEvent) => { if (e.key === 'Escape') { setDd(null); return; } const ch = e.key.toLowerCase(); if (ch.length === 1 && ch >= 'a' && ch <= 'z' && menuRef.current) { const idx = allOpts.findIndex((x) => x.toLowerCase().startsWith(ch)); if (idx >= 0) menuRef.current.scrollTop = idx * ROW_H; } }; document.addEventListener('mousedown', h); document.addEventListener('keydown', kh); return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', kh); }; }, [open, allOpts]); // eslint-disable-line react-hooks/exhaustive-deps
  const [clampH, setClampH] = useState<number | null>(null);
  const spRef = useRef<HTMLElement | null>(null);
  useEffect(() => { if (!open && spRef.current) { spRef.current.style.overflow = ''; spRef.current = null; } }, [open]);
  const toggle = () => { if (open) { setDd(null); setClampH(null); if (spRef.current) { spRef.current.style.overflow = ''; spRef.current = null; } } else if (r.current) { const rect = r.current.getBoundingClientRect(); let sp = r.current.parentElement; while (sp) { const cs = getComputedStyle(sp); if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') break; sp = sp.parentElement; } const spRect = sp ? sp.getBoundingClientRect() : null; const belowSp = spRect ? spRect.bottom - rect.bottom : window.innerHeight - rect.bottom; const above = rect.top; if (belowSp < menuH + 8) { if (sp) { sp.style.overflow = 'visible'; spRef.current = sp; } const h = Math.min(menuH, Math.max(Math.floor(above / ROW_H) * ROW_H, ROW_H * 3)); setClampH(h - 1); setDd('up'); } else { const h = Math.min(menuH, Math.floor(belowSp / ROW_H) * ROW_H); setClampH(h >= ROW_H * 3 ? h : menuH); setDd('down'); } } };
  const flip = dd === 'up';
  const menuOuter: CSSProperties = { position: 'absolute', left: -8, right: -17, background: '#fff', border: '1px solid #d5d9e2', boxShadow: flip ? '0 -4px 16px rgba(0,0,0,.08)' : '0 8px 20px rgba(0,0,0,.08)', zIndex: 60, overflow: 'hidden', minWidth: 160, ...(flip ? { bottom: 'calc(100% + 2px)', borderRadius: '9px 9px 0 0' } : { top: '100%', borderRadius: '0 0 9px 9px' }) };
  const scrollStyle: CSSProperties = { maxHeight: clampH || menuH, overflowY: 'auto' };
  return <div ref={r} style={{ position: 'relative', flex: 1, alignSelf: 'stretch', display: 'flex', alignItems: 'center' }} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
    <div className="dp-fval" style={{ flex: 1 }} onClick={toggle}>
      <span style={{ flex: 1, color: empty ? (hov || open ? 'var(--primary)' : '#cbd5e1') : (open || hov ? 'var(--primary)' : '#64748b'), transition: 'color .12s' }}>{empty ? hint : value}</span>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={open || hov ? 'var(--primary)' : '#94a3b8'} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: empty ? (open || hov ? 1 : .35) : (open || hov ? 1 : 0), transition: 'opacity .12s' }}><polyline points={flip ? '6 15 12 9 18 15' : '6 9 12 15 18 9'} /></svg>
    </div>
    {open && <div style={menuOuter}><div ref={menuRef} className="dd-scroll" style={scrollStyle}>{allOpts.map((x, i) => { const isNone = x === 'None'; const isSel = isNone ? !value : value === x; const isLast = i === allOpts.length - 1; return <div key={x} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 8px 0 14px', cursor: 'pointer', fontSize: 12, color: isNone ? '#94a3b8' : TXT, whiteSpace: 'nowrap', height: ROW_H, boxSizing: 'border-box', borderBottom: isLast ? 'none' : '1px solid #e8eaef' }} onClick={() => { onChange(isNone ? '' : x); setDd(null); }} onMouseEnter={(e) => e.currentTarget.style.background = '#f5f3ff'} onMouseLeave={(e) => e.currentTarget.style.background = ''}><span style={{ fontWeight: isSel ? 600 : 400, color: isSel ? 'var(--primary)' : (isNone ? '#94a3b8' : TXT) }}>{x}</span></div>; })}</div></div>}
  </div>;
}

const CfPhIcon = ({ type }: { type: string }) => type === 'mobile' ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#b0b8c4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><rect x="6" y="2" width="12" height="20" rx="2" /><line x1="10" y1="18" x2="14" y2="18" /></svg> : <svg width="13" height="13" viewBox="0 0 24 24" fill="#b0b8c4" stroke="none" style={{ flexShrink: 0, transform: 'rotate(15deg)' }}><path d="M6.62 10.79c1.44 2.83 3.76 5.15 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" /></svg>;

const CF_SOCIAL_TYPES = ['website', 'linkedin', 'instagram', 'facebook'];
const CF_SOCIAL_LABELS: Record<string, string> = { website: 'Website', linkedin: 'LinkedIn', instagram: 'Instagram', facebook: 'Facebook' };
const CF_SOCIAL_PLACEHOLDERS: Record<string, string> = { website: 'www.website.com', linkedin: 'linkedin.com/in/name', instagram: '@username', facebook: 'facebook.com/name' };
const CfSocialIcon = ({ type, color }: { type: string; color?: string }) => {
  const c = color || '#b0b8c4';
  if (type === 'linkedin') return <svg width="15" height="15" viewBox="0 0 24 24" fill={c} stroke="none" style={{ flexShrink: 0 }}><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>;
  if (type === 'instagram') return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="5" /><circle cx="17.5" cy="6.5" r="1.5" fill={c} stroke="none" /></svg>;
  if (type === 'facebook') return <svg width="15" height="15" viewBox="0 0 24 24" fill={c} stroke="none" style={{ flexShrink: 0 }}><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>;
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" /></svg>;
};

function cfSocialUrl(value: string, type: string): string | null {
  if (!value) return null;
  const v = value.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return v;
  if (type === 'website') return 'https://' + v.replace(/^www\./i, 'www.');
  if (type === 'linkedin') { if (v.includes('linkedin.com')) return 'https://' + v; return 'https://www.linkedin.com/in/' + v.replace(/^@/, ''); }
  if (type === 'instagram') { if (v.includes('instagram.com')) return 'https://' + v; return 'https://www.instagram.com/' + v.replace(/^@/, ''); }
  if (type === 'facebook') { if (v.includes('facebook.com')) return 'https://' + v; return 'https://www.facebook.com/' + v.replace(/^@/, ''); }
  return 'https://' + v;
}

function cfValidEmail(v: string) { if (!v) return true; return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()); }
function cfValidSocial(v: string, type: string) { if (!v || !v.trim()) return true; const s = v.trim(); if (type === 'website') return /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}/i.test(s); if (type === 'linkedin') return !s.includes(' '); if (type === 'instagram') return !s.includes(' '); if (type === 'facebook') return !s.includes(' '); return true; }
function cfValidPhone(v: string) { if (!v || !v.trim()) return true; return !/[a-zA-Z]/.test(v); }

const CF_ERR_STYLE: CSSProperties = { position: 'relative', background: 'var(--danger)', borderRadius: 4, padding: '4px 10px', fontSize: 10, fontWeight: 600, color: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,.15)', lineHeight: 1.3 };
const CF_ERR_ARR: CSSProperties = { position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: -5, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderBottom: '5px solid var(--danger)' };
const CF_PEND_PHONE_STYLE: CSSProperties = { position: 'relative', background: 'var(--warning)', borderRadius: 6, padding: '4px 4px 4px 10px', fontSize: 11, fontWeight: 600, color: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,.15)', lineHeight: 1.3, display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' };
const CF_PEND_PHONE_ARR: CSSProperties = { position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: -5, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderBottom: '5px solid var(--warning)' };
const CF_PEND_BTN: CSSProperties = { background: 'rgba(255,255,255,.18)', border: 'none', borderRadius: 4, padding: '2px 5px', cursor: 'pointer', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transition: 'background .15s' };
const CF_ERR_ARR_DN: CSSProperties = { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: -5, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: '5px solid var(--danger)' };

const CF_EXT_LINK = ({ color }: { color?: string }) => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={color || '#c0c8d4'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>;

const cfFmtBday = (v: string) => { const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[2] + '/' + m[3] + '/' + m[1].slice(2) : v; };
const cfEditBday = (v: string) => { const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[2] + '/' + m[3] + '/' + m[1].slice(2) : v; };
const cfParseBday = (v: string) => { const m = v.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{2,4})$/); if (!m) return v; const yr = m[3].length === 2 ? (parseInt(m[3]) > 50 ? '19' : '20') + m[3] : m[3]; return yr + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0'); };
function cfLiveFmtBday(v: string) {
  if (!v) return v;
  const digits = v.replace(/\D/g, '').slice(0, 6);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return digits.slice(0, 2) + '/' + digits.slice(2);
  return digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
}
function cfValidBday(v: string) {
  if (!v || !v.trim()) return true;
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let yr: number, mo: number, da: number;
  if (m) { yr = parseInt(m[1], 10); mo = parseInt(m[2], 10); da = parseInt(m[3], 10); }
  else {
    m = v.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{2,4})$/);
    if (!m) return false;
    mo = parseInt(m[1], 10); da = parseInt(m[2], 10);
    yr = m[3].length === 2 ? (parseInt(m[3], 10) > 50 ? 1900 : 2000) + parseInt(m[3], 10) : parseInt(m[3], 10);
  }
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || yr < 1900 || yr > 2100) return false;
  const d = new Date(yr, mo - 1, da);
  return d.getFullYear() === yr && d.getMonth() === mo - 1 && d.getDate() === da;
}

// Header icons
const CF_CONNECT_ICON = <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3.5" fill="#94a3b8" stroke="none" /><circle cx="6" cy="12" r="3.5" fill="#94a3b8" stroke="none" /><circle cx="18" cy="19" r="3.5" fill="#94a3b8" stroke="none" /><line x1="8.7" y1="10.7" x2="15.3" y2="6.3" stroke="#94a3b8" strokeWidth="1.2" /><line x1="8.7" y1="13.3" x2="15.3" y2="17.7" stroke="#94a3b8" strokeWidth="1.2" /></svg>;
const CF_ADDR_ICON = <svg width="15" height="15" viewBox="0 0 24 24" fill="#94a3b8" stroke="none"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" /></svg>;
const CF_USER_ICON = <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" /></svg>;
const CF_GROUP_ICON = <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" /></svg>;
const CF_CHKSVG = <svg width="11" height="11" viewBox="0 0 24 24" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'var(--primary)' }}><polyline points="20 6 9 17 4 12" /></svg>;

// ── Filter-bar dropdown for modal ──────────────────────────

function CfFilter({ label, icon, options, selected, onChange, multi, readOnly, showDot, onManage }: {
  label: string; icon: string; options: string[]; selected: string[]; onChange: (v: string[]) => void;
  multi?: boolean; readOnly?: boolean; showDot?: boolean; onManage?: (() => void) | null;
}) {
  const r = useRef<HTMLDivElement | null>(null); const scrollRef = useRef<HTMLDivElement | null>(null); const [o, setO] = useDrop(r); const [xHov, setXHov] = useState(false);
  useEffect(() => { if (!o) return; const ROW_H = 36; const kh = (e: KeyboardEvent) => { if (e.key === 'Escape') { setO(false); return; } const ch = e.key.toLowerCase(); if (ch.length === 1 && ch >= 'a' && ch <= 'z' && scrollRef.current) { const idx = options.findIndex((x) => x.toLowerCase().startsWith(ch)); if (idx >= 0) scrollRef.current.scrollTop = idx * ROW_H; } }; document.addEventListener('keydown', kh); return () => document.removeEventListener('keydown', kh); }, [o, options]); // eslint-disable-line react-hooks/exhaustive-deps
  if (readOnly) {
    return <div className="fdd" style={{ flex: 1, minWidth: 0 }}><div className="ftrig" style={{ cursor: 'default', opacity: .7 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
        <Ic name={icon} size={15} style={{ color: 'var(--icon-indigo)' }} />
        {selected.length > 0 ? <span style={{ fontSize: 12, color: TXT, overflow: 'hidden', flex: 1, minWidth: 0 }}><FmtMulti items={selected} /></span> : <span style={{ color: '#94a3b8', fontSize: 12 }}>{label}</span>}
      </div></div></div>;
  }
  const tog = (v: string) => { if (multi) { onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]); } else { onChange(selected[0] === v ? [] : [v]); setO(false); } };
  return <div className="fdd" ref={r} style={{ flex: 1, minWidth: 0 }}>
    <div className={'ftrig' + (o ? ' open' : '')} onClick={() => setO(!o)} onMouseEnter={() => setXHov(true)} onMouseLeave={() => setXHov(false)}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
        <Ic name={icon} size={15} style={{ color: 'var(--icon-indigo)' }} />
        {selected.length > 0 ? <span style={{ fontSize: 12, color: TXT, overflow: 'hidden', flex: 1, minWidth: 0 }}><FmtMulti items={selected} /></span> : <span style={{ color: '#94a3b8', fontSize: 12 }}>{label}</span>}
      </div>
      {selected.length > 0 && xHov ? <span className="fclear-swap-danger" onClick={(e) => { e.stopPropagation(); onChange([]); }}><Ic name="X" size={14} /></span> : <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : '', display: 'flex' }}><Ic name="ChevronDown" size={15} /></span>}</div>
    {o && <div className="fmenu" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', maxHeight: 'none' }}><div ref={scrollRef} style={{ overflow: 'auto', maxHeight: 36 * 6 }}>{options.map((x) => {
      const isSel = selected.includes(x);
      const isNone = x === 'None';
      return <div key={x} className="fopt" onClick={() => tog(x)}>
        {multi && <div className="fchk">{isSel && CF_CHKSVG}</div>}
        {showDot && (isNone ? <span style={{ display: 'inline-block', width: 10, height: 10, flexShrink: 0 }} /> : <SDot status={x} size={10} />)}
        <span style={{ color: isSel ? TXTNAME : (isNone ? TXTSUB : TXT), fontWeight: isSel ? 600 : 400 }}>{x}</span>
      </div>;
    })}</div>{onManage && <div style={{ borderTop: '1px solid #d4d4e8', background: '#eef1f6', flexShrink: 0, borderRadius: '0 0 6px 6px', marginTop: -1 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', height: 36, cursor: 'pointer', color: TXTSUB, fontSize: 12, fontWeight: 600, lineHeight: 1, transition: 'color .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = TXTSUB; }} onClick={() => { setO(false); onManage(); }}>
        {multi ? <span style={{ width: 15, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ic name="Settings" size={13} /></span> : <Ic name="Settings" size={13} />}<span>Manage</span>
      </div></div>}</div>}
  </div>;
}

// ── Types ───────────────────────────────────────────────────

export interface PersonData {
  name: string;
  company?: string; title?: string; birthday?: string;
  phone1?: string; phone1Type?: string; phone2?: string; phone2Type?: string;
  email?: string; social?: string; socialType?: string;
  address?: string; city?: string; state?: string; zip?: string; country?: string;
  role?: string; id?: string;
}
export interface PeopleUpdate { personId: string; p: PersonData }

export type ContactFormResult =
  | { action: 'create'; person: PersonData; status: string; types: string[]; tags: string[]; source: string; displayAs: string }
  | { action: 'update'; contactId: string; personId: string | null; person: PersonData; peopleUpdates: PeopleUpdate[] | null; status: string; types: string[]; tags: string[]; source: string; displayAs: string }
  | { action: 'link'; linkContactId: string; person: PersonData; role: string; status: string; types: string[]; tags: string[]; source: string }
  | MoveResult
  | DeleteResult;

interface CfForm {
  name: string; company: string; title: string; birthday: string;
  phone1: string; phone1Type: string; phone2: string; phone2Type: string;
  email: string; social: string; socialType: string;
  address: string; city: string; state: string; zip: string; country: string;
  role: string; id?: string;
}
interface CfPersonFull extends Partial<CfForm> { id: string; name?: string; role?: string }
interface CfFullContact {
  id: string; name?: string; company?: string; title?: string; birthday?: string;
  phone1?: string; phone1Type?: string; phone2?: string; phone2Type?: string;
  email?: string; social?: string; socialType?: string;
  address?: string; city?: string; state?: string; zip?: string; country?: string;
  status?: string; types?: string[]; tags?: string[]; source?: string; displayAs?: string;
  people?: CfPersonFull[];
}

export interface ContactFormProps {
  contact?: ContactRow | null;
  personId?: string | null;
  prefillName?: string;
  prefillEmail?: string;
  prefillPhone?: string;
  prefillSource?: string;
  sources?: string[];
  types?: string[];
  tags?: string[];
  contacts?: CfContact[];
  roles?: string[];
  onManageTypes?: () => void;
  onManageTags?: () => void;
  onManageSources?: () => void;
  onManageRoles?: () => void;
  anchorTop?: number;
  pendingPhone?: string;
  onSave: (r: ContactFormResult) => void;
  onClose: () => void;
}

// Default source options (used when no `sources` prop supplied).
const IS = ['Zillow', 'Referral', 'Website', 'LinkedIn', 'Open House', 'Realtor.com', 'Social Media', 'Cold Call'];

export default function ContactForm({
  contact, personId: personIdProp, onSave, onClose,
  prefillName, prefillEmail, prefillPhone, prefillSource,
  sources, types, tags, contacts, roles,
  onManageTypes, onManageTags, onManageSources, onManageRoles,
  anchorTop, pendingPhone,
}: ContactFormProps) {
  const c = (contact || null) as unknown as CfFullContact | null;
  const prefill = { name: prefillName, email: prefillEmail, phone: prefillPhone, source: prefillSource } as { name?: string; email?: string; phone?: string; source?: string; status?: string; types?: string[] };
  const [personId, setPersonId] = useState<string | null>(personIdProp || null);
  const [peopleMenuOpen, setPeopleMenuOpen] = useState(false);
  const peopleTriggerRef = useRef<HTMLDivElement | null>(null); const peopleMenuRef = useRef<HTMLDivElement | null>(null);
  const [personDrafts, setPersonDrafts] = useState<Record<string, CfForm & { _linkRole?: string }>>({});
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const prevPersonIdRef = useRef<string | null>(null);
  const fRef = useRef<CfForm | null>(null); const linkRoleRef = useRef('');
  const [personActionsOpen, setPersonActionsOpen] = useState(false);
  const personActionsRef = useRef<HTMLDivElement | null>(null);
  const [makeStandaloneConfirm, setMakeStandaloneConfirm] = useState<CfPersonFull | null>(null);
  const [, setMoveMode] = useState<'standalone' | 'attach'>('standalone');
  const [, setMoveTarget] = useState<CfContact | null>(null);
  const [, setNewPrimaryForMove] = useState<string | null>(null);
  const [deletePersonConfirm, setDeletePersonConfirm] = useState<DcPerson | null>(null);
  useEffect(() => { if (!makeStandaloneConfirm) return; const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setMakeStandaloneConfirm(null); setMoveTarget(null); setNewPrimaryForMove(null); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, [makeStandaloneConfirm]);
  useEffect(() => { if (!showCloseConfirm) return; const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setShowCloseConfirm(false); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, [showCloseConfirm]);
  useEffect(() => { if (!personActionsOpen) return; const h = (e: MouseEvent) => { if (personActionsRef.current && !personActionsRef.current.contains(e.target as Node)) setPersonActionsOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [personActionsOpen]);
  useEffect(() => { if (!peopleMenuOpen) return; const h = (e: MouseEvent) => { const t = e.target as Node; if (peopleTriggerRef.current && peopleTriggerRef.current.contains(t)) return; if (peopleMenuRef.current && peopleMenuRef.current.contains(t)) return; setPeopleMenuOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [peopleMenuOpen]);
  const isEdit = !!c;
  // Resolve person to edit
  const resolvePerson = (): CfForm => {
    if (!isEdit || !c) return { name: prefill?.name || '', company: '', title: '', birthday: '', phone1: prefill?.phone || '', phone1Type: 'mobile', phone2: '', phone2Type: 'mobile', email: prefill?.email || '', social: '', socialType: 'website', address: '', city: '', state: '', zip: '', country: '', role: 'Primary' };
    const people = c.people && c.people.length > 0 ? c.people : null;
    if (people && personId) { const p = people.find((x) => x.id === personId); if (p) return { ...(p as unknown as CfForm) }; }
    if (people) { const primary = people.find((p) => p.role === 'Primary'); if (primary) return { ...(primary as unknown as CfForm) }; }
    return { name: c.name || '', company: c.company || '', title: c.title || '', birthday: c.birthday || '', phone1: c.phone1 || '', phone1Type: c.phone1Type || 'mobile', phone2: c.phone2 || '', phone2Type: c.phone2Type || 'mobile', email: c.email || '', social: c.social || '', socialType: c.socialType || 'website', address: c.address || '', city: c.city || '', state: c.state || '', zip: c.zip || '', country: c.country || '', role: 'Primary' };
  };
  const origPerson = resolvePerson();
  const isPrimary = origPerson.role === 'Primary';

  // Person state
  const [f, setF] = useState<CfForm>({ ...origPerson });
  const ADDR_KEYS = ['address', 'city', 'state', 'zip'];
  const pSv = (k: keyof CfForm, v: string) => { if (k === 'country' && v) cfLastCountry = v; setF((p) => { const next = { ...p, [k]: v }; if (ADDR_KEYS.includes(k) && v && !p.country && cfLastCountry) next.country = cfLastCountry; return next; }); };

  // Contact-level state
  const [status, setStatus] = useState(c ? c.status || '' : (prefill?.status || ''));
  const [cTypes, setCTypes] = useState<string[]>(c ? [...(c.types || [])] : (prefill?.types ? [...prefill.types] : []));
  const [cTags, setCTags] = useState<string[]>(c ? [...(c.tags || [])] : []);
  const [cSource, setCSource] = useState(c ? c.source || '' : (prefill?.source || ''));
  const [displayAs, setDisplayAs] = useState(c ? c.displayAs || 'person' : 'person');

  // Link to contact (for add mode)
  const [linkContact, setLinkContact] = useState<CfContact | null>(null);
  const [linkRole, setLinkRole] = useState(() => (isEdit && origPerson.role && origPerson.role !== 'Primary') ? origPerson.role : '');
  const [, setCGroups] = useState<string[]>([]);
  const isLinked = !!linkContact;
  const editingSecondary = isEdit && !isPrimary;
  const firstRenderRef = useRef(true);
  useEffect(() => { fRef.current = f; linkRoleRef.current = linkRole; });
  useEffect(() => { if (firstRenderRef.current) { firstRenderRef.current = false; prevPersonIdRef.current = personId; return; } const prevId = prevPersonIdRef.current; if (prevId && fRef.current) { setPersonDrafts((d) => ({ ...d, [prevId]: { ...fRef.current!, _linkRole: linkRoleRef.current } })); } const draft = personId ? personDrafts[personId] : undefined; if (draft) { setF({ ...draft }); setLinkRole(draft._linkRole || ''); } else { setF({ ...origPerson }); setLinkRole((origPerson.role && origPerson.role !== 'Primary') ? origPerson.role : ''); } prevPersonIdRef.current = personId; }, [personId]); // eslint-disable-line react-hooks/exhaustive-deps
  const roleRef = useRef<HTMLDivElement | null>(null); const [roleOpen, setRoleOpen] = useDrop(roleRef);
  const [localRoles, setLocalRoles] = useState<string[]>(() => [...(roles || CF_RELATIONSHIPS)]);
  const [showManageRoles, setShowManageRoles] = useState(false);

  // Active field tracking
  const [activeField, setActiveField] = useState<string | null>(null); const cfStateRef = useRef<CfCommitRef>({}); const cfZipRef = useRef<CfCommitRef>({});
  const countryTouchedRef = useRef(!!(f && f.country));
  useEffect(() => {
    if (countryTouchedRef.current) return;
    if (f.country) return;
    if (!(f.address || f.city || f.state || f.zip)) return;
    let lastCountry = '';
    try { lastCountry = localStorage.getItem('velocity-last-country') || ''; } catch { /* ignore */ }
    if (lastCountry) { pSv('country', lastCountry); countryTouchedRef.current = true; }
  }, [f.address, f.city, f.state, f.zip]); // eslint-disable-line react-hooks/exhaustive-deps
  const [socialHov, setSocialHov] = useState(false);
  const [emailErr, setEmailErr] = useState(false); const [phone1Err, setPhone1Err] = useState(false); const [phone2Err, setPhone2Err] = useState(false); const [birthdayErr, setBirthdayErr] = useState(false);
  const pendingPhoneTarget = pendingPhone ? (origPerson.phone1 ? 'phone2' : 'phone1') : null;
  const [pendingPhoneDismissed, setPendingPhoneDismissed] = useState(false);
  const [socialErr, setSocialErr] = useState(false);

  // Row styling
  const HC = '#94a3b8';
  const W = '#fff'; const A = '#f9fafb';
  const RW = (bg: string, active: boolean): CSSProperties => ({ background: active ? '#fff' : bg, padding: '0 16px', display: 'flex', alignItems: 'center', minHeight: 42, borderBottom: '1px solid #e5e7eb', position: 'relative', outline: active ? '2px solid var(--primary)' : 'none', outlineOffset: '-1px', zIndex: active ? 3 : 'auto' });
  const RW_LAST = (bg: string, active?: boolean): CSSProperties => ({ background: active ? '#fff' : bg, padding: '0 16px', display: 'flex', alignItems: 'center', minHeight: 42, borderRadius: '0 0 9px 9px', position: 'relative', outline: active ? '2px solid var(--primary)' : 'none', outlineOffset: '-1px', zIndex: active ? 3 : 'auto' });
  const CARD_WRAP: CSSProperties = { background: '#fff', borderRadius: 10, border: '1px solid #d5d9e2', overflow: 'visible', boxShadow: '0 1px 3px rgba(0,0,0,.04)' };
  const HDR_BAR: CSSProperties = { display: 'flex', alignItems: 'center', padding: '6px 16px', background: '#eef1f6', minHeight: 42, boxSizing: 'border-box', borderBottom: '1px solid #d5d9e2', borderRadius: '9px 9px 0 0' };
  const HDR_LBL: CSSProperties = { fontSize: 11, fontWeight: 600, color: HC, textTransform: 'uppercase', letterSpacing: '.5px' };
  const ini = f.name ? f.name.trim().split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() : '?';

  // Phone swap
  const canSwap = !!f.phone1 && !!f.phone2;
  const doSwap = (e: React.MouseEvent) => { e.stopPropagation(); setF((p) => ({ ...p, phone1: p.phone2, phone2: p.phone1, phone1Type: p.phone2Type, phone2Type: p.phone1Type })); };
  const SwapArrow = ({ dir }: { dir: 'up' | 'down' }) => canSwap ? <div style={{ position: 'absolute', right: 10, top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3, opacity: 0, transition: 'opacity .15s' }} className="phone-swap"><div onClick={doSwap} onMouseEnter={(e) => { const svg = e.currentTarget.querySelector('svg'); if (svg) svg.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { const svg = e.currentTarget.querySelector('svg'); if (svg) svg.style.color = '#c0c8d4'; }} style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: 6 }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#c0c8d4', transition: 'color .15s' }}>{dir === 'down' ? <><polyline points="12 3 12 21" /><polyline points="6 15 12 21 18 15" /></> : <><polyline points="12 3 12 21" /><polyline points="6 9 12 3 18 9" /></>}</svg></div></div> : null;

  // Display As toggle — only for primary with company
  const showDisplayToggle = isPrimary && !isLinked && f.name.trim() && f.company;
  const EyeToggle = ({ mode }: { mode: 'individual' | 'company' }) => {
    if (!showDisplayToggle) return null; const active = mode === 'individual' ? (!displayAs || displayAs === 'individual' || displayAs === 'person') : displayAs === mode;
    return <div className="dp-eye" style={{ position: 'absolute', right: 10, top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', zIndex: 3, transition: 'opacity .15s' }}>
      <Tip text={mode === 'individual' ? 'Display as Individual' : 'Display as Company'} pos="top" delay={700}>
        <div onClick={(e) => { e.stopPropagation(); setDisplayAs(mode === 'individual' ? 'person' : 'company'); }} onMouseEnter={(e) => { if (!active) { const svg = e.currentTarget.querySelector('svg'); if (svg) svg.style.color = 'var(--primary)'; } }} onMouseLeave={(e) => { if (!active) { const svg = e.currentTarget.querySelector('svg'); if (svg) svg.style.color = '#c0c8d4'; } }} style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: 6 }}>
          {active ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" fill="#94a3b8" /></svg> : <Ic name="Eye" size={14} style={{ color: '#c0c8d4', transition: 'color .15s' }} />}
        </div></Tip></div>;
  };

  // Save handler
  const [nameErr, setNameErr] = useState(false);
  useEffect(() => { if (f.name.trim()) setNameErr(false); }, [f.name]);
  const hasErrors = emailErr || socialErr || phone1Err || phone2Err || birthdayErr;
  const originalsRef = useRef({ status: c?.status || '', types: [...(c?.types || [])], tags: [...(c?.tags || [])], source: c?.source || '', displayAs: c?.displayAs || '' });
  const arrEq = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
  const classificationDirty = (() => { const o = originalsRef.current; return o.status !== status || !arrEq(o.types, cTypes) || !arrEq(o.tags, cTags) || o.source !== cSource || (o.displayAs || '') !== (displayAs || ''); })();
  const origCurrent = useMemo<CfPersonFull | null>(() => { if (!isEdit || !c) return null; const peopleArr = c.people && c.people.length > 0 ? c.people : null; if (peopleArr && personId) { const p = peopleArr.find((x) => x.id === personId); if (p) return p; } if (peopleArr) { return peopleArr.find((p) => p.role === 'Primary') || null; } return null; }, [personId, c, isEdit]);
  const currentDirty = (() => { if (!origCurrent) return false; const keys = ['name', 'company', 'title', 'birthday', 'phone1', 'phone1Type', 'phone2', 'phone2Type', 'email', 'address', 'city', 'state', 'zip', 'country']; return keys.some((k) => ((f as unknown as Record<string, string>)[k] || '') !== ((origCurrent as unknown as Record<string, string>)[k] || '')) || (!!linkRole && linkRole !== (origCurrent.role || '')); })();
  const isDirty = isEdit && (classificationDirty || Object.keys(personDrafts).length > 0 || currentDirty);
  const doSave = () => {
    const personData: CfForm = { ...f };
    if (cfStateRef.current && cfStateRef.current.getCurrentValue) {
      const live = cfStateRef.current.getCurrentValue();
      if (live !== undefined && live !== null) personData.state = live;
    }
    if (cfZipRef.current && cfZipRef.current.getCurrentValue) {
      const live = cfZipRef.current.getCurrentValue();
      if (live !== undefined && live !== null) personData.zip = live;
    }
    if (!personData.name.trim()) { setNameErr(true); setTimeout(() => setNameErr(false), 2500); return; }
    if (hasErrors) { return; }
    if (isLinked && linkContact) {
      onSave({ action: 'link', linkContactId: linkContact.id, person: personData, role: linkRole || 'Other', status, types: cTypes, tags: cTags, source: cSource });
    } else if (isEdit && c) {
      if (editingSecondary && linkRole) personData.role = linkRole;
      const merged: Record<string, CfForm & { _linkRole?: string }> = { ...personDrafts }; if (personId) merged[personId] = { ...personData, _linkRole: linkRole };
      const peopleUpdates: PeopleUpdate[] = Object.entries(merged).map(([pid, data]) => { const { _linkRole, ...rest } = data; const up: PersonData = { ...rest }; if (_linkRole && _linkRole !== 'Primary') up.role = _linkRole; else if (_linkRole === 'Primary') up.role = 'Primary'; return { personId: pid, p: up }; });
      onSave({ action: 'update', contactId: c.id, personId: personId || null, person: personData, peopleUpdates: peopleUpdates.length > 1 ? peopleUpdates : null, status, types: cTypes, tags: cTags, source: cSource, displayAs });
    } else {
      onSave({ action: 'create', person: personData, status, types: cTypes, tags: cTags, source: cSource, displayAs });
    }
  };
  const handleClose = () => { if (isDirty) { setShowCloseConfirm(true); } else { onClose(); } };
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; if (makeStandaloneConfirm || showCloseConfirm || deletePersonConfirm || personActionsOpen || peopleMenuOpen) return; handleClose(); }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); });

  const classEditable = true;

  return <div style={{ position: 'fixed', inset: 0, background: anchorTop ? 'transparent' : 'rgba(0,0,0,.4)', display: 'flex', alignItems: anchorTop ? 'flex-start' : 'center', justifyContent: 'center', zIndex: 1000, padding: anchorTop ? '0 16px 16px' : 16, pointerEvents: anchorTop ? 'none' : 'auto' }} onClick={handleClose}>
    <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 1120, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: anchorTop ? ('calc(100vh - ' + (anchorTop + 16) + 'px)') : 'calc(100vh - 32px)', marginTop: anchorTop || 0, pointerEvents: 'auto' }} onClick={(e) => e.stopPropagation()}>

      {/* ── Header ── */}
      <div style={{ background: 'var(--primary)', padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0, position: 'relative', WebkitFontSmoothing: 'antialiased' }}>
        {(() => { const peeps = isEdit && c && c.people && c.people.length > 1 ? c.people : null; const isGroupEdit = !!peeps; const currentId = personId || (peeps ? peeps.find((p) => p.role === 'Primary')?.id : null); return <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: '#fff', display: 'flex' }}>{isGroupEdit ? CF_GROUP_ICON : CF_USER_ICON}</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>
              {isEdit ? 'Edit Contact' : 'New Contact'}
            </span>
          </div>
          {isEdit && c && !isGroupEdit && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, pointerEvents: 'none' }}>{CF_STAR}<span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)' }}>{displayAs === 'company' && (c.company || f.company) ? (c.company || f.company) : (c.name || f.name || 'Contact')}</span></div>}
          {isEdit && c && isGroupEdit && (() => { const promotingName = editingSecondary && linkRole === 'Primary' ? (f.name || '') : null; const displayName = promotingName || (displayAs === 'company' && (c.company || f.company) ? (c.company || f.company) : (c.name || f.name || 'Contact')); return <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}><div ref={peopleTriggerRef} className="cf-people-trigger" onClick={() => setPeopleMenuOpen(!peopleMenuOpen)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 6, cursor: 'pointer', pointerEvents: 'auto' }} onMouseEnter={(e) => { e.currentTarget.querySelectorAll<HTMLElement>('.cf-people-shade').forEach((el) => el.style.color = '#fff'); }} onMouseLeave={(e) => { if (peopleMenuOpen) return; e.currentTarget.querySelectorAll<HTMLElement>('.cf-people-shade').forEach((el) => el.style.color = 'rgba(255,255,255,.85)'); }}>{CF_STAR}<span className="cf-people-shade" style={{ fontSize: 12, fontWeight: 600, color: peopleMenuOpen ? '#fff' : 'rgba(255,255,255,.85)', transition: 'color .15s' }}>{displayName}</span><span className="cf-people-shade" style={{ fontSize: 11, fontWeight: 600, color: peopleMenuOpen ? '#fff' : 'rgba(255,255,255,.85)', transition: 'color .15s' }}>+{peeps!.length - 1}</span><Ic name="ChevronDown" size={12} style={{ color: peopleMenuOpen ? '#fff' : 'rgba(255,255,255,.85)', transform: peopleMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s,color .15s' }} /></div>{peopleMenuOpen && <div ref={peopleMenuRef} style={{ position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none', borderRadius: '0 0 10px 10px', boxShadow: '0 10px 24px rgba(0,0,0,.18), -3px 4px 12px rgba(0,0,0,.07), 3px 4px 12px rgba(0,0,0,.07)', zIndex: 70, minWidth: 240, overflow: 'hidden', pointerEvents: 'auto' }}>{[...peeps!].sort((a, b) => (a.role === 'Primary' ? -1 : b.role === 'Primary' ? 1 : 0)).map((p, i, arr) => { const active = p.id === currentId; const isPri = p.role === 'Primary'; const roleLabel = isPri ? 'Primary' : (p.role || ''); return <div key={p.id} className="cf-people-row" onClick={() => { setPersonId(p.id); setPeopleMenuOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', cursor: 'pointer', fontSize: 12, background: '#fff', borderBottom: i < arr.length - 1 ? '1px solid #e8eaef' : 'none', transition: 'background .12s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}><span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, color: active && !isPri ? 'var(--violet)' : '#94a3b8' }}>{isPri ? CF_STAR : <Ic name="Link" size={12} />}</span><span style={{ flex: 1, minWidth: 0, color: active ? 'var(--violet)' : '#475569', fontWeight: active ? 600 : 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name || 'Unnamed'}</span>{roleLabel && <span style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', flexShrink: 0 }}>{roleLabel}</span>}</div>; })}</div>}</div>; })()}
        </>; })()}
        {!isEdit && isLinked && linkContact && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, pointerEvents: 'none' }}>{CF_STAR}<span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)' }}>{linkContact.name}</span></div>}
        <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s', pointerEvents: 'auto', position: 'relative', zIndex: 2 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={handleClose}><Ic name="X" size={15} /></div>
      </div>

      {/* ── Classification Bar ── */}
      <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '12px 24px', flexShrink: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <CfFilter label="Status" icon="Signal" options={[...STATUSES]} selected={status ? [status] : []} onChange={(v) => {
            const picked = v[0];
            setStatus(picked === 'None' ? '' : (picked || ''));
          }} showDot readOnly={!classEditable} />
          <CfFilter label="Type" icon="UserType" options={types || [...TYPES]} selected={cTypes} onChange={setCTypes} multi readOnly={!classEditable} onManage={classEditable ? onManageTypes : null} />
          <CfFilter label="Tags" icon="Tag" options={tags || []} selected={cTags} onChange={setCTags} multi readOnly={!classEditable} onManage={classEditable ? onManageTags : null} />
          <CfFilter label="Source" icon="Globe" options={sources || IS} selected={cSource ? [cSource] : []} onChange={(v) => setCSource(v[0] || '')} readOnly={!classEditable} onManage={classEditable ? onManageSources : null} />
          {!isEdit && <CfLinkSearch contacts={contacts || []} onSelect={(lc: CfContact) => { setLinkContact(lc); const x = lc as unknown as CfFullContact; setStatus(x.status || ''); setCTypes([...(x.types || [])]); setCTags([...(x.tags || [])]); setCSource(x.source || ''); }} linkContact={linkContact} onClear={() => { setLinkContact(null); setLinkRole(''); setStatus(''); setCTypes([]); setCGroups([]); setCTags([]); setCSource(''); }} />}
        </div>
      </div>

      {/* ── 3-Column Body ── */}
      <div style={{ padding: '24px 24px 0', overflowY: roleOpen ? 'visible' : 'auto', flex: 1, minHeight: 0, background: '#fff' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 24, paddingBottom: 24 }}>

          {/* Column 1: Info */}
          <div style={CARD_WRAP}>
            <div style={HDR_BAR}>
              {isEdit && c ? (() => {
                const isGroupCtx = !!(c.people && c.people.length > 1);
                const toggleOpen = () => setPersonActionsOpen(!personActionsOpen);
                return <div ref={personActionsRef} className={'cf-person-trigger cf-person-group' + (personActionsOpen ? ' active' : '')} style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', minWidth: 0, flexShrink: 1, position: 'relative' }} onClick={toggleOpen}>
                  <div className="cf-person-av" style={{ width: 30, height: 30, borderRadius: '50%', background: '#fff', border: '1.5px solid #d5d9e2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#a0a8b8', flexShrink: 0, marginRight: 8, lineHeight: 1, transition: 'border-color .12s,color .12s' }}><span className="cf-person-av-ini">{ini}</span></div>
                  <span className="cf-person-name" style={{ fontSize: 11, fontWeight: 600, color: HC, textTransform: 'uppercase', letterSpacing: '.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, transition: 'color .12s' }}>{f.name || 'Name'}</span>
                  <span className="cf-person-chev" style={{ display: 'inline-flex', marginLeft: 4, flexShrink: 0, opacity: personActionsOpen ? 1 : 0, transform: personActionsOpen ? 'rotate(180deg)' : 'none', transition: 'opacity .15s, transform .15s', pointerEvents: 'none' }}><Ic name="ChevronDown" size={11} style={{ color: 'var(--primary)' }} /></span>
                  {personActionsOpen && <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: -17, background: '#fff', border: '1px solid #d5d9e2', borderRadius: '0 0 10px 10px', boxShadow: '0 6px 12px rgba(0,0,0,.08), -2px 2px 6px rgba(0,0,0,.04), 2px 2px 6px rgba(0,0,0,.04)', zIndex: 80, width: 170, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>{isGroupCtx && <div className="cf-menu-move" onClick={() => { setPersonActionsOpen(false); const p = c.people!.find((pp) => pp.id === personId); const pp = p || c.people!.find((x) => x.role === 'Primary'); if (pp) { setMoveMode('standalone'); setMoveTarget(null); const elig = (c.people || []).filter((x) => x.id !== pp.id && x.role !== 'Primary'); setNewPrimaryForMove(elig.length === 1 ? elig[0].id : null); setMakeStandaloneConfirm(pp); } }} style={{ padding: '10px 16px', fontSize: 12, color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #e8eaef' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; const ic = e.currentTarget.querySelector('svg'); if (ic) ic.style.color = 'var(--violet)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; const ic = e.currentTarget.querySelector('svg'); if (ic) ic.style.color = '#94a3b8'; }}><div style={{ width: 30, display: 'flex', justifyContent: 'center', flexShrink: 0 }}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#94a3b8', flexShrink: 0 }}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg></div><span>Move Contact</span></div>}<div onClick={() => { setPersonActionsOpen(false); if (isGroupCtx) { const p = c.people!.find((pp) => pp.id === personId); const pp2 = p || c.people!.find((x) => x.role === 'Primary'); if (pp2) setDeletePersonConfirm(pp2 as DcPerson); } else { setDeletePersonConfirm({ id: null as unknown as string, name: c.name || 'Contact', role: 'Primary' }); } }} style={{ padding: '10px 16px', fontSize: 12, color: 'var(--danger)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#fef2f2'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}><div style={{ width: 30, display: 'flex', justifyContent: 'center', flexShrink: 0 }}><Ic name="Trash" size={13} style={{ color: 'var(--danger)' }} /></div><span>Delete Contact</span></div></div>}
                </div>;
              })() :
                <><div style={{ width: 30, height: 30, borderRadius: '50%', background: '#fff', border: '1.5px solid #d5d9e2', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: '#a0a8b8', flexShrink: 0, marginRight: 8, lineHeight: 1 }}>{ini}</div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: HC, textTransform: 'uppercase', letterSpacing: '.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, transition: 'color .12s' }}>{f.name || 'Name'}</span></>}
              <div style={{ flex: 1 }} />
              {(isLinked || editingSecondary) ? (() => { const roleFiltered = localRoles.filter((r3) => r3 !== 'Primary' && r3 !== linkRole); const showPrimaryOpt = editingSecondary; return <div ref={roleRef} style={{ position: 'relative', flexShrink: 0, marginLeft: 8 }}>
                <div onClick={() => setRoleOpen(!roleOpen)} style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', padding: '3px 4px', transition: 'color .12s' }} onMouseEnter={(e) => { (e.currentTarget.querySelector('span') as HTMLElement).style.color = 'var(--primary)'; }} onMouseLeave={(e) => { if (roleOpen) return; (e.currentTarget.querySelector('span') as HTMLElement).style.color = linkRole ? HC : '#c0c8d4'; }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: roleOpen ? 'var(--primary)' : (linkRole ? HC : '#c0c8d4'), whiteSpace: 'nowrap', transition: 'color .12s' }}>{linkRole || 'Relationship'}</span>
                  <Ic name="ChevronDown" size={11} style={{ color: roleOpen ? 'var(--primary)' : '#94a3b8', transform: roleOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s,color .12s', flexShrink: 0 }} />
                </div>
                {roleOpen && <div style={{ position: 'absolute', top: 'calc(100% + 10px)', right: -16, background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none', borderRadius: '0 0 10px 10px', boxShadow: '0 6px 12px rgba(0,0,0,.08), -2px 2px 6px rgba(0,0,0,.04), 2px 2px 6px rgba(0,0,0,.04)', zIndex: 61, width: 170, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 260 }}><div style={{ overflowY: 'auto', maxHeight: 180 }}>{showPrimaryOpt && <><div onClick={() => { setLinkRole('Primary'); setRoleOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 16px', fontSize: 12, color: '#64748b', cursor: 'pointer', transition: 'background .15s' }} onMouseEnter={(e) => e.currentTarget.style.background = '#f5f3ff'} onMouseLeave={(e) => e.currentTarget.style.background = ''}>{CF_STAR}<span>Primary</span></div><div style={{ height: 1, background: '#e8eaef' }} /></>}{roleFiltered.map((r3, i, arr) => <Fragment key={r3}><div onClick={() => { setLinkRole(r3); setRoleOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 16px', fontSize: 12, color: '#64748b', cursor: 'pointer', transition: 'background .15s' }} onMouseEnter={(e) => e.currentTarget.style.background = '#f5f3ff'} onMouseLeave={(e) => e.currentTarget.style.background = ''}>{r3}</div>{i < arr.length - 1 && <div style={{ height: 1, background: '#e8eaef' }} />}</Fragment>)}</div>
                  <div style={{ borderTop: '1px solid #e8eaef', background: '#f9fafb', flexShrink: 0, borderRadius: '0 0 10px 10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 16px', height: 34, cursor: 'pointer', color: TXTSUB, fontSize: 12, fontWeight: 400, lineHeight: 1, transition: 'color .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = TXTSUB; }} onClick={(e) => { e.stopPropagation(); setRoleOpen(false); setShowManageRoles(true); }}><Ic name="Settings" size={13} /><span>Manage</span></div></div></div>}
              </div>; })() : <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginLeft: 8, flexShrink: 0 }}>{CF_STAR}<span style={{ fontSize: 11, fontWeight: 600, color: HC, whiteSpace: 'nowrap' }}>Primary</span></div>}
            </div>
            <div style={RW(W, activeField === 'name')}><CfRow lbl="Name" onActive={(v) => setActiveField(v ? 'name' : null)}><CfTextField value={f.name} onChange={(v) => pSv('name', v)} placeholder="Name" /></CfRow><EyeToggle mode="individual" /></div>
            <div style={RW(A, activeField === 'company')}><CfRow lbl="Company" onActive={(v) => setActiveField(v ? 'company' : null)}><CfTextField value={f.company} onChange={(v) => pSv('company', v)} placeholder="Company" /></CfRow><EyeToggle mode="company" /></div>
            <div style={RW(W, activeField === 'title')}><CfRow lbl="Title" onActive={(v) => setActiveField(v ? 'title' : null)}><CfTextField value={f.title} onChange={(v) => pSv('title', v)} placeholder="Title" /></CfRow></div>
            <div style={{ position: 'relative' }}><div style={RW_LAST(A, activeField === 'birthday')}><CfRow lbl="Birthday" onActive={(v) => setActiveField(v ? 'birthday' : null)}><CfTextField value={f.birthday} onChange={(v) => pSv('birthday', v)} displayFmt={cfFmtBday} editFmt={cfEditBday} parseFmt={cfParseBday} liveFmt={cfLiveFmtBday} validate={cfValidBday} onInvalid={setBirthdayErr} placeholder="MM/DD/YY" /></CfRow></div>
              {birthdayErr && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', bottom: '100%', marginBottom: 7, zIndex: 10 }}><div style={CF_ERR_STYLE}>Invalid Date<div style={CF_ERR_ARR_DN} /></div></div>}</div>
          </div>

          {/* Column 2: Connect */}
          <div style={CARD_WRAP}>
            <div style={{ ...HDR_BAR, gap: 6 }}>{CF_CONNECT_ICON}<span style={HDR_LBL}>Connect</span></div>
            <div style={{ position: 'relative' }}><div style={RW(W, activeField === 'phone1')} onMouseEnter={(e) => { const s = e.currentTarget.querySelector('.phone-swap') as HTMLElement; if (s) s.style.opacity = '1'; }} onMouseLeave={(e) => { const s = e.currentTarget.querySelector('.phone-swap') as HTMLElement; if (s) s.style.opacity = '0'; }}>
              <CfRow lbl="Phone 1" onActive={(v) => setActiveField(v ? 'phone1' : null)}>
                <div className="dp-fval" style={{ fontSize: 12, color: '#64748b' }} onClick={() => { }}>
                  <Tip text={f.phone1Type === 'mobile' ? 'Change to Phone' : 'Change to Mobile'} pos="top" delay={700}>
                    <span style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', padding: 6, margin: -6, borderRadius: 4, transition: 'background .12s' }} onClick={(e) => { e.stopPropagation(); pSv('phone1Type', f.phone1Type === 'mobile' ? 'office' : 'mobile'); }} onMouseEnter={(e) => { const fr = e.currentTarget.closest('.dp-frow'); if (fr) fr.classList.add('icon-hov'); const svg = e.currentTarget.querySelector('svg'); if (svg) { svg.style.stroke = f.phone1Type === 'mobile' ? 'var(--primary)' : 'none'; svg.style.fill = f.phone1Type === 'mobile' ? 'none' : 'var(--primary)'; } }} onMouseLeave={(e) => { const fr = e.currentTarget.closest('.dp-frow'); if (fr) fr.classList.remove('icon-hov'); const svg = e.currentTarget.querySelector('svg'); if (svg) { svg.style.stroke = f.phone1Type === 'mobile' ? '#b0b8c4' : 'none'; svg.style.fill = f.phone1Type === 'mobile' ? 'none' : '#b0b8c4'; } }}>
                      <CfPhIcon type={f.phone1Type} />
                    </span></Tip>
                  <CfTextField value={f.phone1} onChange={(v) => pSv('phone1', fmtPhone(v) || v)} placeholder="(000) 000-0000" validate={cfValidPhone} onInvalid={setPhone1Err} />
                </div></CfRow><SwapArrow dir="down" /></div>
              {phone1Err && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', top: '100%', marginTop: 7, zIndex: 10 }}><div style={CF_ERR_STYLE}>Invalid Phone Number<div style={CF_ERR_ARR} /></div></div>}
              {pendingPhoneTarget === 'phone1' && pendingPhone && !pendingPhoneDismissed && !f.phone1 && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', top: '100%', marginTop: 7, zIndex: 10 }}><div style={CF_PEND_PHONE_STYLE}>
                <span>{pendingPhone}</span>
                <Tip text="Add" pos="top" delay={250}><button onClick={() => { pSv('phone1', fmtPhone(pendingPhone) || pendingPhone); setPendingPhoneDismissed(true); }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.35)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.18)'; }} style={CF_PEND_BTN}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg></button></Tip>
                <Tip text="Dismiss" pos="top" delay={250}><button onClick={() => setPendingPhoneDismissed(true)} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.35)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.18)'; }} style={CF_PEND_BTN}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg></button></Tip>
                <div style={CF_PEND_PHONE_ARR} />
              </div></div>}</div>

            <div style={{ position: 'relative' }}><div style={RW(A, activeField === 'phone2')} onMouseEnter={(e) => { const s = e.currentTarget.querySelector('.phone-swap') as HTMLElement; if (s) s.style.opacity = '1'; }} onMouseLeave={(e) => { const s = e.currentTarget.querySelector('.phone-swap') as HTMLElement; if (s) s.style.opacity = '0'; }}>
              <CfRow lbl="Phone 2" onActive={(v) => setActiveField(v ? 'phone2' : null)}>
                <div className="dp-fval" style={{ fontSize: 12, color: '#64748b' }} onClick={() => { }}>
                  <Tip text={f.phone2Type === 'mobile' ? 'Change to Phone' : 'Change to Mobile'} pos="top" delay={700}>
                    <span style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', padding: 6, margin: -6, borderRadius: 4, transition: 'background .12s' }} onClick={(e) => { e.stopPropagation(); pSv('phone2Type', f.phone2Type === 'mobile' ? 'office' : 'mobile'); }} onMouseEnter={(e) => { const fr = e.currentTarget.closest('.dp-frow'); if (fr) fr.classList.add('icon-hov'); const svg = e.currentTarget.querySelector('svg'); if (svg) { svg.style.stroke = f.phone2Type === 'mobile' ? 'var(--primary)' : 'none'; svg.style.fill = f.phone2Type === 'mobile' ? 'none' : 'var(--primary)'; } }} onMouseLeave={(e) => { const fr = e.currentTarget.closest('.dp-frow'); if (fr) fr.classList.remove('icon-hov'); const svg = e.currentTarget.querySelector('svg'); if (svg) { svg.style.stroke = f.phone2Type === 'mobile' ? '#b0b8c4' : 'none'; svg.style.fill = f.phone2Type === 'mobile' ? 'none' : '#b0b8c4'; } }}>
                      <CfPhIcon type={f.phone2Type} />
                    </span></Tip>
                  <CfTextField value={f.phone2} onChange={(v) => pSv('phone2', fmtPhone(v) || v)} placeholder="(000) 000-0000" validate={cfValidPhone} onInvalid={setPhone2Err} />
                </div></CfRow><SwapArrow dir="up" /></div>
              {phone2Err && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', top: '100%', marginTop: 7, zIndex: 10 }}><div style={CF_ERR_STYLE}>Invalid Phone Number<div style={CF_ERR_ARR} /></div></div>}
              {pendingPhoneTarget === 'phone2' && pendingPhone && !pendingPhoneDismissed && !f.phone2 && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', top: '100%', marginTop: 7, zIndex: 10 }}><div style={CF_PEND_PHONE_STYLE}>
                <span>{pendingPhone}</span>
                <Tip text="Add" pos="top" delay={250}><button onClick={() => { pSv('phone2', fmtPhone(pendingPhone) || pendingPhone); setPendingPhoneDismissed(true); }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.35)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.18)'; }} style={CF_PEND_BTN}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg></button></Tip>
                <Tip text="Dismiss" pos="top" delay={250}><button onClick={() => setPendingPhoneDismissed(true)} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.35)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.18)'; }} style={CF_PEND_BTN}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg></button></Tip>
                <div style={CF_PEND_PHONE_ARR} />
              </div></div>}</div>

            <div style={{ position: 'relative' }}><div style={RW(W, activeField === 'email')}><CfRow lbl="Email" onActive={(v) => setActiveField(v ? 'email' : null)}><CfTextField value={f.email} onChange={(v) => pSv('email', v)} placeholder="name@email.com" validate={cfValidEmail} onInvalid={setEmailErr} /></CfRow></div>
              {emailErr && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', top: '100%', marginTop: 7, zIndex: 10 }}><div style={CF_ERR_STYLE}>Invalid Email Address<div style={CF_ERR_ARR} /></div></div>}</div>
            <div style={{ position: 'relative' }}><div style={RW_LAST(A, activeField === 'social')} onMouseEnter={(e) => { const el = e.currentTarget.querySelector('.social-open') as HTMLElement; if (el) el.style.opacity = '1'; }} onMouseLeave={(e) => { const el = e.currentTarget.querySelector('.social-open') as HTMLElement; if (el) el.style.opacity = '0'; }}>
              <CfRow lbl="Social" onActive={(v) => setActiveField(v ? 'social' : null)}>
                <div className="dp-fval" style={{ fontSize: 12, color: '#64748b', gap: 0 }} onClick={() => { }}>
                  <div style={{ display: 'flex', alignItems: 'center', padding: '12px 6px 12px 0', margin: '-12px 0' }} onMouseEnter={(e) => { setSocialHov(true); const fr = e.currentTarget.closest('.dp-frow'); if (fr) fr.classList.add('icon-hov'); }} onMouseLeave={(e) => { setSocialHov(false); const fr = e.currentTarget.closest('.dp-frow'); if (fr) fr.classList.remove('icon-hov'); }}>
                    <Tip text={CF_SOCIAL_LABELS[f.socialType]} pos="top" delay={700} persistent>
                      <span style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', padding: 6, margin: -6, borderRadius: 4, transition: 'background .12s' }} onClick={(e) => { e.stopPropagation(); const idx = CF_SOCIAL_TYPES.indexOf(f.socialType); pSv('socialType', CF_SOCIAL_TYPES[(idx + 1) % CF_SOCIAL_TYPES.length]); setSocialErr(!!f.social && !cfValidSocial(f.social, CF_SOCIAL_TYPES[(idx + 1) % CF_SOCIAL_TYPES.length])); }}>
                        <CfSocialIcon type={f.socialType} color={socialHov ? 'var(--primary)' : '#b0b8c4'} />
                      </span></Tip></div>
                  <CfTextField value={f.social} onChange={(v) => pSv('social', v)} placeholder={CF_SOCIAL_PLACEHOLDERS[f.socialType] || 'Social'} validate={(v) => cfValidSocial(v, f.socialType)} onInvalid={setSocialErr} />
                </div></CfRow>
              {f.social && activeField !== 'social' && <div className="social-open" style={{ position: 'absolute', right: 10, top: 0, bottom: 0, display: 'flex', alignItems: 'center', zIndex: 3, opacity: 0, transition: 'opacity .15s' }}>
                <Tip text={'Open ' + CF_SOCIAL_LABELS[f.socialType]} pos="top" delay={500}>
                  <div onClick={(e) => { e.stopPropagation(); const url = cfSocialUrl(f.social, f.socialType); if (url) window.open(url, '_blank'); }} onMouseEnter={(e) => { const svg = e.currentTarget.querySelector('svg'); if (svg) { svg.style.stroke = 'var(--primary)'; } }} onMouseLeave={(e) => { const svg = e.currentTarget.querySelector('svg'); if (svg) { svg.style.stroke = '#c0c8d4'; } }} style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: 6 }}>
                    <CF_EXT_LINK />
                  </div></Tip></div>}
            </div>
              {socialErr && <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', justifyContent: 'center', top: '100%', marginTop: 7, zIndex: 10 }}><div style={CF_ERR_STYLE}>Invalid {CF_SOCIAL_LABELS[f.socialType] || 'Social'} URL<div style={CF_ERR_ARR} /></div></div>}</div>
          </div>

          {/* Column 3: Address */}
          <div style={CARD_WRAP}>
            <div style={{ ...HDR_BAR, justifyContent: 'space-between' }}><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{CF_ADDR_ICON}<span style={HDR_LBL}>Address</span></div></div>
            <div style={RW(W, activeField === 'street')}><CfRow lbl="Street" onActive={(v) => setActiveField(v ? 'street' : null)}><CfTextField value={f.address} onChange={(v) => pSv('address', v)} placeholder="Street" /></CfRow></div>
            <div style={RW(A, activeField === 'city')}><CfRow lbl="City" onActive={(v) => setActiveField(v ? 'city' : null)}><CfTextField value={f.city} onChange={(v) => pSv('city', v)} placeholder="City" /></CfRow></div>
            <div style={RW(W, activeField === 'statezip')}><CfRow lbl="State Zip" onActive={(v) => { setActiveField(v ? 'statezip' : null); if (!v) { if (cfStateRef.current.cancel) cfStateRef.current.cancel(); if (cfZipRef.current.cancel) cfZipRef.current.cancel(); } }}>
              <div style={{ display: 'flex', alignItems: 'center', flex: 1, gap: 0 }}>
                <CfTextField value={f.state} onChange={(v) => pSv('state', v)} autoWidth placeholder="State" commitRef={cfStateRef} />
                <CfTextField value={f.zip} onChange={(v) => pSv('zip', v)} autoWidth placeholder="Zip" commitRef={cfZipRef} />
              </div>
              {activeField === 'statezip' && <div className="dp-chk-wrap" style={{ position: 'absolute', right: 10, top: 0, bottom: 0, display: 'flex', alignItems: 'center', zIndex: 3 }}><span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'color .12s', padding: 6, color: '#b0b8c8' }} onMouseDown={(e) => e.preventDefault()} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={(e) => { e.stopPropagation(); if (cfStateRef.current.commit) cfStateRef.current.commit(); if (cfZipRef.current.commit) cfZipRef.current.commit(); const el = document.activeElement as HTMLElement; if (el && el.tagName === 'INPUT') { (el as HTMLInputElement).dataset.commit = '1'; el.blur(); } setActiveField(null); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg></span></div>}
            </CfRow>
            </div>
            <div style={RW_LAST(A)}><CfRow lbl="Country"><CfDropField value={f.country || ''} options={CF_COUNTRIES} onChange={(v) => {
              pSv('country', v);
              countryTouchedRef.current = true;
              try { if (v) localStorage.setItem('velocity-last-country', v); } catch { /* ignore */ }
            }} placeholder="Select" /></CfRow></div>
          </div>

        </div>
      </div>

      {/* ── Footer ── */}
      <div style={{ borderTop: '1px solid #d4d4e8', padding: '14px 24px', display: 'flex', justifyContent: 'center', background: '#e6e9f0', flexShrink: 0, borderRadius: '0 0 12px 12px' }}>
        <div style={{ position: 'relative', display: 'inline-flex' }}>
          {nameErr && <div style={{ position: 'absolute', bottom: '100%', left: '50%', transform: 'translateX(-50%)', marginBottom: 8, whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 10 }}>
            <div style={{ position: 'relative', background: 'var(--danger)', borderRadius: 4, padding: '5px 10px', fontSize: 11, fontWeight: 600, color: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,.15)', lineHeight: 1.3 }}>Name Required
              <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: -5, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: '5px solid var(--danger)' }} /></div></div>}
          <button onClick={doSave} style={{ height: 32, width: 96, padding: 0, fontSize: 11, fontWeight: 600, letterSpacing: '.04em', border: '1px solid ' + (hasErrors ? '#d4d4e8' : '#b0b8c4'), borderRadius: 5, background: hasErrors ? '#f0f0f4' : '#f8f9fb', color: hasErrors ? '#c8ccd4' : '#a0a8b8', cursor: hasErrors ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transition: 'all .15s', textTransform: 'uppercase', opacity: hasErrors ? .5 : 1 }} onMouseEnter={(e) => { if (hasErrors) return; e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }} onMouseLeave={(e) => { if (hasErrors) return; e.currentTarget.style.background = '#f8f9fb'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#b0b8c4'; }}>Save</button>
        </div>
      </div>

      {showManageRoles && <ManageListModal open onClose={() => setShowManageRoles(false)} title="Manage Relationships" items={localRoles.filter((r3) => r3 !== 'Primary')} onAdd={(v) => setLocalRoles((p) => [...p, v].sort())} onRename={(o2, n2) => setLocalRoles((p) => p.map((x) => x === o2 ? n2 : x))} onDelete={(v) => { setLocalRoles((p) => p.filter((x) => x !== v)); if (linkRole === v) setLinkRole(''); }} icon="Users" zIndex={1100} />}
      {makeStandaloneConfirm && <MoveContactModal contact={contact as unknown as CfContact} person={makeStandaloneConfirm as unknown as MoveContactPerson} contacts={(contacts || []) as unknown as CfContact[]} onClose={() => { setMakeStandaloneConfirm(null); setMoveTarget(null); setNewPrimaryForMove(null); }} onConfirm={(r: MoveResult) => { setMakeStandaloneConfirm(null); setMoveTarget(null); setNewPrimaryForMove(null); if (onSave) onSave(r); onClose(); }} />}
      {deletePersonConfirm && <DeleteContactModal contact={contact as unknown as DcContact} person={deletePersonConfirm} onClose={() => setDeletePersonConfirm(null)} onConfirm={(r: DeleteResult) => { setDeletePersonConfirm(null); if (onSave) onSave(r); onClose(); }} />}
      {showCloseConfirm && (() => { const affectedIds = new Set(Object.keys(personDrafts)); if (personId && currentDirty) affectedIds.add(personId); const n = affectedIds.size; const countLabel = n === 0 ? (classificationDirty ? 'Classification Changed' : 'Changes') : (n === 1 ? '1 Changed Contact' : n + ' Changed Contacts'); return <ConfirmModal open onClose={() => setShowCloseConfirm(false)} onConfirm={() => { setShowCloseConfirm(false); onClose(); }} iconName="AlertTriangle" title="Discard Changes" itemName={countLabel} message={n > 1 ? 'Discard all Changes to this Contact Group?' : 'Discard all Changes to this Contact?'} destructive />; })()}
    </div>
  </div>;
}

