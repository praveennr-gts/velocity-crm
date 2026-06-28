"use client";
// DuplicateCompare — the field-by-field comparison + merge picker for ONE
// duplicate group. Fields are rows, the duplicate records are columns. Pick
// which record is KEPT (primary) via the toggle atop each column; for any field
// click a value's dot to make it win — or click the selected dot again to DROP
// the field (left empty in the merge). Type is a whole-set pick; Tags are a
// per-value toggleable union (all kept unless excluded). The first column
// carries the cues: a Duplicate/Possible chip and the matched field(s) accented.
//
// Self-contained per-group state so it can render inline on the Duplicates page
// OR inside a modal opened from the duplicates overview. The host owns the
// actual merge (vApi) and the "not duplicates" decision via onMerge/onDismiss.
import { useState, useRef, useLayoutEffect, useEffect } from 'react';
import { suggestSurvivor, normEmail, normPhone, normName, normCompany, type DedupContact, type DuplicateGroup } from '@/lib/crm/dedup';
import { createPortal } from 'react-dom';
import { Ic } from '@/components/crm/Ic';
import Tip from '@/components/crm/Tip';

const NONE = '__none__'; // fieldPicks sentinel: field deselected → empty in the merge

const str = (v: unknown): string => (v || v === 0 ? String(v) : '');
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
// Format an ISO birthday (YYYY-MM-DD) as MM/DD/YY — same as the contact form.
const fmtBday = (v: string) => { const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[2] + '/' + m[3] + '/' + m[1].slice(2) : v; };

// 'pick' = single value, one winner. 'pickset' = a multi-value set kept as a
// whole from ONE record (Type — small/defined). 'union' = per-value multi-select
// across records (Tags — open-ended, keep any).
// `get` is the DISPLAY string (shown in the cell). `mergeVal`, when present, is
// the RAW value sent to the merge — e.g. Birthday displays MM/DD/YY but merges
// ISO (YYYY-MM-DD). `mergeFields` writes SEVERAL columns at once — Address shows
// one joined line but merges street/city/state/zip each into its own field.
type FieldDef = { key: string; label: string; kind: 'pick' | 'pickset' | 'union'; get: (c: DedupContact) => string; getArr?: (c: DedupContact) => string[]; mergeVal?: (c: DedupContact) => string; mergeFields?: (c: DedupContact) => Record<string, unknown> };
const addressOf = (c: DedupContact) => ['address', 'city', 'state', 'zip'].map((k) => str((c as Record<string, unknown>)[k])).filter(Boolean).join(', ');
// Row order follows the new-contact modal (identity → connect), then the
// classification fields (Status, Type, Source, Tags) grouped at the bottom.
const FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', kind: 'pick', get: (c) => str(c.name) },
  { key: 'company', label: 'Company', kind: 'pick', get: (c) => str(c.company) },
  { key: 'title', label: 'Title', kind: 'pick', get: (c) => str((c as Record<string, unknown>).title) },
  { key: 'birthday', label: 'Birthday', kind: 'pick', get: (c) => fmtBday(str((c as Record<string, unknown>).birthday)), mergeVal: (c) => str((c as Record<string, unknown>).birthday) },
  { key: 'phone1', label: 'Phone 1', kind: 'pick', get: (c) => str(c.phone1) },
  { key: 'phone2', label: 'Phone 2', kind: 'pick', get: (c) => str(c.phone2) },
  { key: 'email', label: 'Email', kind: 'pick', get: (c) => str(c.email) },
  { key: 'social', label: 'Social', kind: 'pick', get: (c) => str((c as Record<string, unknown>).social) },
  { key: 'address', label: 'Address', kind: 'pick', get: (c) => addressOf(c), mergeFields: (c) => { const g = (k: string) => str((c as Record<string, unknown>)[k]); return { address: g('address'), city: g('city'), state: g('state'), zip: g('zip') }; } },
  { key: 'status', label: 'Status', kind: 'pick', get: (c) => str((c as Record<string, unknown>).status) },
  { key: 'types', label: 'Type', kind: 'pickset', get: (c) => arr((c as Record<string, unknown>).types).join(', '), getArr: (c) => arr((c as Record<string, unknown>).types) },
  { key: 'source', label: 'Source', kind: 'pick', get: (c) => str((c as Record<string, unknown>).source) },
  { key: 'tags', label: 'Tags', kind: 'union', get: () => '', getArr: (c) => arr((c as Record<string, unknown>).tags) },
];

const SUB = '#94a3b8';
const AMBER = 'var(--warning)'; // match cues (matched field accent + matched values) — keeps the table's amber language
// A Contact Group — a multi-person contact (a family, or a company team). A merge
// never folds a group INTO an individual (that would destroy the group), so the
// group is always the survivor; this gates who can be chosen as "keep".
const isContactGroup = (c: DedupContact) => (((c as { people?: unknown[] }).people)?.length || 0) > 1;

const POP_ROW_H = 32; // popover row height — the popover sizes to a whole number of these (no partial rows)
// Multi-value display: comma-separated values that fit, then a right-aligned "+N"
// button. Clicking it opens a column-width popover (portaled to escape the modal's
// corner clip) listing every value alpha-sorted, one per row — like a standard submenu.
function MultiOverflow({ values, accent }: { values: string[]; accent?: boolean }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [vis, setVis] = useState(values.length);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ bottom: number; left: number; width: number; maxRows: number } | null>(null);
  const PLUS_W = 36; // space reserved on the right for the "+N" button
  const items = [...values].sort((a, b) => a.localeCompare(b)); // alpha order in field + popover

  const measure = () => {
    const el = wrapRef.current; if (!el) return;
    const totalW = el.clientWidth;
    if (!totalW || items.length <= 1) { setVis(items.length); return; }
    const cs = getComputedStyle(el);
    const cv = document.createElement('canvas').getContext('2d'); if (!cv) return;
    cv.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const sepW = cv.measureText(', ').width;
    let used = 0; let fit = 0;
    for (let i = 0; i < items.length; i++) {
      const iw = cv.measureText(items[i]).width;
      const rem = items.length - (i + 1);
      const need = (i > 0 ? sepW : 0) + iw + (rem > 0 ? PLUS_W : 0);
      if (used + need <= totalW || i === 0) { used += (i > 0 ? sepW : 0) + iw; fit = i + 1; } else break;
    }
    setVis(fit);
  };
  useLayoutEffect(measure, [values]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { const t = e.target as Node; if (!wrapRef.current?.contains(t) && !popRef.current?.contains(t)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!items.length) return <span style={{ color: '#cbd5e1' }}>—</span>;
  const shown = items.slice(0, vis);
  const rem = items.length - vis;
  const toggle = () => {
    if (open) { setOpen(false); return; }
    const cell = (wrapRef.current?.closest('[data-cmpcell]') as HTMLElement | null) || wrapRef.current;
    if (!cell) return;
    const r = cell.getBoundingClientRect();
    // Open ABOVE the row (tags/type sit near the modal's bottom): the popover's
    // bottom attaches flush to the row top, width matches the full column. maxRows
    // = whole rows that fit in the space above (no partial row at the cut).
    setPos({ bottom: window.innerHeight - r.top, left: r.left, width: r.width, maxRows: Math.max(1, Math.floor((r.top - 20) / POP_ROW_H)) });
    setOpen(true);
  };
  return (
    <div ref={wrapRef} style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: accent ? AMBER : '#334155' }}>{shown.join(', ')}</span>
      {rem > 0 && (
        <button onClick={(e) => { e.stopPropagation(); toggle(); }}
          style={{ flexShrink: 0, border: '1px solid', borderColor: open ? 'var(--primary)' : '#d4d4e8', background: open ? 'var(--primary)' : '#fff', color: open ? '#fff' : '#94a3b8', borderRadius: 4, fontSize: 10.5, fontWeight: 700, padding: '1px 6px', cursor: 'pointer', lineHeight: 1.5, fontFamily: "'Open Sans',sans-serif", transition: 'color .12s, border-color .12s' }}
          onMouseEnter={(e) => { if (!open) { e.currentTarget.style.color = 'var(--primary)'; e.currentTarget.style.borderColor = 'var(--primary)'; } }}
          onMouseLeave={(e) => { if (!open) { e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.borderColor = '#d4d4e8'; } }}>+{rem}</button>
      )}
      {open && pos && createPortal((() => {
        const sorted = items; // already alpha
        const rows = Math.min(sorted.length, pos.maxRows); // whole rows only
        return (
          <div ref={popRef} style={{ position: 'fixed', bottom: pos.bottom, left: pos.left, width: pos.width, height: rows * POP_ROW_H + 2 /* +2 = top/bottom border, so rows fit exactly (no partial) */, background: '#fff', border: '1px solid #d4d4e8', borderRadius: '6px 6px 0 0', boxShadow: '0 -6px 20px rgba(0,0,0,.12)', zIndex: 2200, overflowY: sorted.length > rows ? 'auto' : 'hidden', fontFamily: "'Open Sans',sans-serif", animation: 'dupPopRise .26s cubic-bezier(.16,.84,.44,1)' }}>
            {sorted.map((t, i) => (
              <div key={t} style={{ height: POP_ROW_H, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', fontSize: 12, color: '#64748b', borderBottom: i < sorted.length - 1 ? '1px solid #e2e8f0' : 'none' }}>
                <span style={{ width: 15, flexShrink: 0, display: 'inline-flex', justifyContent: 'center' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: '#c2c8d2' }} /></span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{t}</span>
              </div>
            ))}
          </div>
        );
      })(), document.body)}
    </div>
  );
}

// Single-line value with a custom tooltip ONLY when the text is actually clipped
// (mirrors the dashboard's OverflowCell), preserving the merge cell's color/strike.
function OverflowVal({ text, color, strike, tipNode }: { text: string; color: string; strike?: boolean; tipNode?: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [over, setOver] = useState(false);
  const measure = () => { const el = ref.current; if (el) setOver(el.scrollWidth > el.clientWidth + 1); };
  useLayoutEffect(() => { measure(); }, [text]);
  return (
    // persistent → the tip stays while the cursor is over the value (time to read a
    // long address); tipNode lets multi-value fields (Type) list one per line.
    <Tip text={tipNode ?? text} pos="top" align="left" delay={400} portal persistent disabled={!over || !text} wrapStyle={{ display: 'block', flex: 1, minWidth: 0, overflow: 'hidden' }} tipStyle={{ maxWidth: 300, whiteSpace: 'normal', lineHeight: 1.6, textAlign: 'left', fontSize: 11.5, color: '#64748b' }}>
      <span ref={ref} onMouseEnter={measure} style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color, textDecoration: strike ? 'line-through' : 'none', cursor: over ? 'pointer' : 'inherit' }}>{text}</span>
    </Tip>
  );
}


export default function DuplicateCompare({ group: g, onMerge, onDismiss, busy, initialPrimaryId, onClose }: {
  group: DuplicateGroup;
  onMerge: (survivorId: string, mergeIds: string[], fields: Record<string, unknown>) => void;
  onDismiss: (group: DuplicateGroup) => void;
  busy: boolean;
  initialPrimaryId?: string; // the survivor picked on the list; modal opens on it
  onClose?: () => void;       // header close (X) — host clears the open group
}) {
  const [primarySel, setPrimarySel] = useState<string | null>(null);
  const [fieldPicks, setFieldPicks] = useState<Record<string, string>>({});
  const [tagOff, setTagOff] = useState<Set<string>>(new Set()); // contact ids whose tags are excluded from the merge union

  const primaryOf = () => {
    const id = primarySel ?? initialPrimaryId ?? suggestSurvivor(g).id;
    // If a Contact Group is in the set it must be the survivor — coerce any stray
    // individual pick so the group is never folded away.
    if (g.contacts.some(isContactGroup)) { const c = g.contacts.find((x) => x.id === id); if (!c || !isContactGroup(c)) return (g.contacts.find(isContactGroup) as DedupContact).id; }
    return id;
  };
  const setPrimary = (id: string) => { setPrimarySel(id); setFieldPicks({}); /* reset per-field overrides to the new primary */ };
  const pickField = (fk: string, cid: string) => setFieldPicks((p) => ({ ...p, [fk]: cid }));
  const toggleTagCol = (id: string) => setTagOff((p) => { const s = new Set(p); if (s.has(id)) s.delete(id); else s.add(id); return s; });

  // Which record's value wins for a pick-field: NONE (deselected) → empty; an
  // explicit override; else the primary (if it has a value); else the first record that does.
  const winnerId = (f: FieldDef): string => {
    const override = fieldPicks[f.key];
    if (override === NONE) return '';
    if (override) return override;
    const pid = primaryOf();
    const primary = g.contacts.find((c) => c.id === pid);
    if (primary && f.get(primary)) return pid;
    const withVal = g.contacts.find((c) => f.get(c));
    return withVal ? withVal.id : pid;
  };

  const handleMerge = () => {
    const sid = primaryOf();
    const mergeIds = g.contacts.map((c) => c.id).filter((id) => id !== sid);
    if (!mergeIds.length) return;
    // Resolved field values to set on the survivor (sent to the backend merge).
    const fields: Record<string, unknown> = {};
    for (const f of FIELDS) {
      if (f.kind === 'union') {
        // Union tags across the kept (non-excluded) records.
        const u = Array.from(new Set(g.contacts.filter((c) => !tagOff.has(c.id)).flatMap((c) => f.getArr!(c)))).filter(Boolean);
        if (u.length) fields[f.key] = u;
      } else if (f.kind === 'pickset') {
        const win = g.contacts.find((c) => c.id === winnerId(f));
        fields[f.key] = win ? f.getArr!(win) : []; // chosen record's whole set (or [] when dropped)
      } else if (f.mergeFields) {
        // Composite field (Address): write each component to its OWN column so the
        // chosen record's street/city/state/zip stay separate; a drop clears them all.
        const win = g.contacts.find((c) => c.id === winnerId(f));
        Object.assign(fields, win ? f.mergeFields(win) : { address: '', city: '', state: '', zip: '' });
      } else {
        // Send the resolved value, incl. '' when the agent deselected the field
        // (a drop clears the survivor's value). Name can't be dropped (identity).
        // mergeVal (when present) sends the raw stored value, not the display string.
        const win = g.contacts.find((c) => c.id === winnerId(f));
        fields[f.key] = win ? (f.mergeVal ? f.mergeVal(win) : f.get(win)) : '';
      }
    }
    onMerge(sid, mergeIds, fields);
  };

  const pid = primaryOf();
  const cols = g.contacts;
  // Two+ Contact Groups in one set → never auto-merge. Combining two curated
  // rosters (whose primary wins? do members de-dupe?) is a human decision, so the
  // modal flags it for manual review instead of merging.
  const groupCount = cols.filter(isContactGroup).length;
  const mergeBlocked = groupCount >= 2;
  const visibleFields = FIELDS.filter((f) => f.kind === 'union'
    ? cols.some((c) => f.getArr!(c).length)
    : cols.some((c) => f.get(c)));
  const gridCols = `150px repeat(${cols.length}, minmax(0, 1fr))`;
  const SEP = '1px solid #e2e8f0'; // grid dividers (matches the rest)
  // Exact fields that collided (from the matcher) → accented in the first
  // column. Per-field, so an empty Phone 2 never shows a false "match".
  const matched = new Set<string>(g.matchedFields);
  // The exact normalized values that collided → painted purple in their
  // cells, so the agent sees *where* the match is (incl. phone1↔phone2).
  const matchVals = new Set<string>(g.matchValues);
  const isMatchVal = (c: DedupContact, key: string): boolean => {
    if (key === 'email') { const e = normEmail(c.email); return !!e && matchVals.has(e); }
    if (key === 'phone1') { const p = normPhone(c.phone1); return !!p && matchVals.has(p); }
    if (key === 'phone2') { const p = normPhone(c.phone2); return !!p && matchVals.has(p); }
    // Name & Company are a pair (both must match) — keyed nm@@co.
    if (key === 'name' || key === 'company') { const nm = normName(c.name); const co = normCompany(c.company); return !!nm && !!co && matchVals.has(nm + '@@' + co); }
    return false;
  };
  const footerBtn: React.CSSProperties = { height: 32, width: 134, padding: '0 12px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, letterSpacing: '.5px', textTransform: 'uppercase', color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s', whiteSpace: 'nowrap' };
  const hoverPrimary = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; };
  const hoverReset = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; };

  return (
    <div style={{ borderRadius: 12, overflow: 'hidden', background: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,.2)' }}>
      {/* Standard modal header — purple bar + merge icon + title + close X. */}
      <div style={{ background: 'var(--primary)', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 8, WebkitFontSmoothing: 'antialiased' }}>
        <Ic name="Layers" size={16} style={{ color: '#fff' }} />
        <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Merge Contacts</span>
        {onClose && (
          <div title="Close" onClick={onClose} style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}><Ic name="X" size={15} /></div>
        )}
      </div>
      {/* Comparison grid — confidence + matched-field cues live in the first column */}
      <div style={{ display: 'grid', gridTemplateColumns: gridCols, fontSize: 11.5, color: '#334155', paddingLeft: 1 }}>
        {/* Header row — corner = Duplicate/Possible chip; each column = Keep / Remove toggle + open icon */}
        <div style={{ borderBottom: SEP, padding: '13px 12px 11px', display: 'flex', alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: 'var(--warning)' }}>{g.confidence === 'high' ? 'Duplicate' : 'Possible duplicate'}</span>
        </div>
        {cols.map((c) => {
          const keep = c.id === pid;
          // A Contact Group present → only it can be kept; an individual can only merge in.
          const canKeep = groupCount === 0 || isContactGroup(c);
          const locked = !keep && !canKeep;
          const dot = <span aria-hidden className={keep || locked ? undefined : 'dup-cmp-dot'} style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${keep ? 'var(--primary)' : '#cbd5e1'}`, background: keep ? 'var(--primary)' : '#fff' }} />;
          const text = <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: keep ? 'var(--primary)' : '#94a3b8' }}>{keep ? 'Keep this contact' : locked ? 'Merges into group' : 'Remove this contact'}</span>;
          return (
            <label key={c.id} className={locked ? undefined : 'dup-cmp-hot'} style={{ borderBottom: SEP, borderLeft: SEP, padding: '13px 12px 11px', cursor: locked ? 'not-allowed' : 'pointer', background: '#fff', display: 'flex', alignItems: 'center', gap: 8, opacity: locked ? .6 : 1 }}>
              <input type="radio" name={`pri-${g.key}`} checked={keep} disabled={locked} onChange={() => { if (canKeep) setPrimary(c.id); }} style={{ position: 'absolute', opacity: 0, width: 0, height: 0 }} />
              {locked
                ? <Tip text="Individual Contact Can Only Merge Into the Contact Group" pos="top" tipStyle={{ maxWidth: 240, whiteSpace: 'normal', textAlign: 'center' }} wrapStyle={{ display: 'flex', alignItems: 'center', gap: 8 }}>{dot}{text}</Tip>
                : <>{dot}{text}</>}
            </label>
          );
        })}

        {/* Field rows — Name first; matched fields accented in the first column */}
        {visibleFields.map((f) => {
          const isMatched = matched.has(f.key);
          const labelCell = (
            <div style={{ padding: '10px 12px', borderBottom: SEP, borderLeft: `3px solid ${isMatched ? AMBER : 'transparent'}`, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.3px', color: isMatched ? AMBER : SUB }}>{f.label}</span>
              {isMatched && <span title="This field matched — why these are flagged as duplicates" style={{ marginLeft: 'auto', display: 'inline-flex', color: AMBER }}><Ic name="Copy" size={13} /></span>}
            </div>
          );
          if (f.kind === 'union') {
            // One include circle per column (filled = this contact's tags join the merge;
            // click to drop them wholesale). Tags shown left-justified, as many as fit + "+N".
            return (
              <div key={f.key} style={{ display: 'contents' }}>
                {labelCell}
                {cols.map((c) => {
                  const tags = f.getArr!(c);
                  const on = !tagOff.has(c.id);
                  return (
                    <div key={c.id} data-cmpcell style={{ padding: '9px 12px', borderBottom: SEP, borderLeft: SEP, display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      {tags.length ? (
                        <>
                          <Tip text={on ? 'Remove All Tags' : 'Merge All Tags'} pos="top" wrapStyle={{ flexShrink: 0 }}>
                            <span onClick={() => toggleTagCol(c.id)} className={on ? undefined : 'dup-cmp-dot'} style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${on ? 'var(--primary)' : '#cbd5e1'}`, background: on ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                              {on
                                ? <Ic name="Check" size={9} style={{ color: '#fff' }} />
                                : <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="3" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>}
                            </span>
                          </Tip>
                          {/* Comma values that fit + a right-aligned "+N" button; click opens a
                              column-width popover with all tags, alpha, one per row. */}
                          <div style={{ flex: 1, minWidth: 0, display: 'flex', opacity: on ? 1 : .4 }}>
                            <MultiOverflow values={tags} />
                          </div>
                        </>
                      ) : (
                        <><span style={{ width: 15, flexShrink: 0 }} /><span style={{ color: '#cbd5e1', fontSize: 12.5 }}>—</span></>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          }
          const win = winnerId(f);
          const dropped = !win; // every value deselected → field is empty after merge
          return (
            <div key={f.key} style={{ display: 'contents' }}>
              {labelCell}
              {cols.map((c, ci) => {
                const v = f.get(c);
                const isWin = c.id === win && !!v;
                const clickable = !!v; // click to select as winner, or click the selected one again to drop the field
                const onPick = () => { if (!isWin) pickField(f.key, c.id); else if (f.key !== 'name') pickField(f.key, NONE); };
                return (
                  <div key={c.id} data-cmpcell className={clickable ? 'dup-cmp-hot' : undefined} onClick={clickable ? onPick : undefined}
                    style={{ padding: '9px 12px', borderBottom: SEP, borderLeft: SEP, background: isWin ? 'rgba(var(--primary-rgb),.06)' : '#fff', cursor: clickable ? 'pointer' : 'default', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {clickable
                      ? <span className={isWin ? undefined : 'dup-cmp-dot'} style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${isWin ? 'var(--primary)' : '#cbd5e1'}`, background: isWin ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{isWin && <Ic name="Check" size={9} style={{ color: '#fff' }} />}</span>
                      : <span style={{ width: 15, flexShrink: 0 }} />}
                    {f.key === 'types' ? (() => {
                      const tv = [...f.getArr!(c)].sort((a, b) => a.localeCompare(b));
                      return <OverflowVal text={tv.join(', ')} color={dropped ? '#cbd5e1' : '#334155'} strike={!!(v && dropped)} tipNode={<>{tv.map((t) => <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 0' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: '#c2c8d2', flexShrink: 0 }} />{t}</div>)}</>} />;
                    })() : <OverflowVal text={v} color={dropped ? '#cbd5e1' : isMatchVal(c, f.key) ? AMBER : '#334155'} strike={!!(v && dropped)} />}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {mergeBlocked && (
        <div style={{ padding: '10px 20px', borderTop: SEP, background: '#fff7ed', color: '#9a3412', fontSize: 11.5, lineHeight: 1.5 }}>
          Two Contact Groups share a person. Combining groups isn&apos;t automated — review the overlap above and reconcile by hand.
        </div>
      )}
      {/* Footer — review-and-confirm: the merge note doubles as the confirmation. */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '13px 20px', borderTop: SEP, background: '#eef1f6' }}>
        <Tip text="Keep Separate · Not Duplicate" pos="top">
          <button onClick={() => onDismiss(g)} disabled={busy} style={footerBtn} onMouseEnter={hoverPrimary} onMouseLeave={hoverReset}>Keep</button>
        </Tip>
        <Tip text={mergeBlocked ? 'Two multi-person contacts — review and merge manually' : 'Merge Selected Fields Into One Contact'} pos="top">
          <button onClick={handleMerge} disabled={busy || mergeBlocked} style={{ ...footerBtn, cursor: (busy || mergeBlocked) ? 'default' : 'pointer', opacity: (busy || mergeBlocked) ? .5 : 1 }} onMouseEnter={(e) => { if (!busy && !mergeBlocked) hoverPrimary(e); }} onMouseLeave={hoverReset}>{busy ? 'Merging…' : 'Merge'}</button>
        </Tip>
      </div>
    </div>
  );
}
