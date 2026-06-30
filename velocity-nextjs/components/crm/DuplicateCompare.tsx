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
type FieldDef = { key: string; label: string; kind: 'pick' | 'pickset' | 'union'; get: (c: DedupContact) => string; getArr?: (c: DedupContact) => string[]; mergeVal?: (c: DedupContact) => string; mergeFields?: (c: DedupContact) => Record<string, unknown>; mergeKey?: string };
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
  // 'social' intentionally omitted — no contacts column on the backend (per docs/PR/52.md).
  { key: 'address', label: 'Address', kind: 'pick', get: (c) => addressOf(c), mergeFields: (c) => { const g = (k: string) => str((c as Record<string, unknown>)[k]); return { address: g('address'), city: g('city'), state: g('state'), zip: g('zip') }; } },
  { key: 'status', label: 'Status', kind: 'pick', get: (c) => str((c as Record<string, unknown>).status) },
  { key: 'types', label: 'Type', kind: 'pickset', get: (c) => arr((c as Record<string, unknown>).types).join(', '), getArr: (c) => arr((c as Record<string, unknown>).types) },
  { key: 'source', label: 'Source', kind: 'pick', get: (c) => str((c as Record<string, unknown>).source) },
  { key: 'tags', label: 'Tags', kind: 'union', mergeKey: 'tag_labels', get: () => '', getArr: (c) => arr((c as Record<string, unknown>).tags) },
];

const SUB = '#94a3b8';
const AMBER = 'var(--warning)'; // match cues (matched field accent + matched values) — keeps the table's amber language
// A Contact Group — a multi-person contact (a family, or a company team). Used to
// show the group glyph + "Keep contact group" label on the survivor toggle.
const isContactGroup = (c: DedupContact) => (((c as { people?: unknown[] }).people)?.length || 0) > 1;
// A group member (person within a Contact Group). De-dupe people by email, else name.
type PersonObj = { id?: string; name?: string; role?: string; email?: string; phone1?: string; phone2?: string; [k: string]: unknown };
const peopleArr = (c: DedupContact): PersonObj[] => { const p = (c as { people?: unknown }).people; return Array.isArray(p) ? (p as PersonObj[]) : []; };
const personKey = (p: { email?: string; name?: string }): string => normEmail(p.email) || normName(p.name) || '';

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
          style={{ flexShrink: 0, border: '1px solid', borderColor: open ? 'var(--primary)' : '#d4d4e8', background: open ? 'var(--primary)' : '#fff', color: open ? '#fff' : '#94a3b8', borderRadius: 4, fontSize: 10.5, fontWeight: 600, padding: '1px 6px', cursor: 'pointer', lineHeight: 1.5, fontFamily: "'Open Sans',sans-serif", transition: 'color .12s, border-color .12s' }}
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

type PersonItem = { name: string; primary?: boolean };
// Like MultiOverflow but for group members: the primary (when present) gets a gold ★,
// additional members a 🔗 link (matching search). Overflows to a column-width popover,
// one name per row. No email/phone here — the matching contact is reconciled in the field
// grid above, so this list is never the duplicate (and never needs the amber match cue).
function PeopleOverflow({ people }: { people: PersonItem[] }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [vis, setVis] = useState(people.length);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ bottom: number; left: number; width: number; maxRows: number } | null>(null);
  const PLUS_W = 36; const STAR_W = 15;
  const measure = () => {
    const el = wrapRef.current; if (!el) return;
    const totalW = el.clientWidth;
    if (!totalW || people.length <= 1) { setVis(people.length); return; }
    const cs = getComputedStyle(el);
    const cv = document.createElement('canvas').getContext('2d'); if (!cv) return;
    cv.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const sepW = cv.measureText(', ').width;
    let used = 0; let fit = 0;
    for (let i = 0; i < people.length; i++) {
      const iw = cv.measureText(people[i].name).width + (people[i].primary ? STAR_W : 0);
      const rem = people.length - (i + 1);
      const need = (i > 0 ? sepW : 0) + iw + (rem > 0 ? PLUS_W : 0);
      if (used + need <= totalW || i === 0) { used += (i > 0 ? sepW : 0) + iw; fit = i + 1; } else break;
    }
    setVis(fit);
  };
  useLayoutEffect(measure, [people]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { const t = e.target as Node; if (!wrapRef.current?.contains(t) && !popRef.current?.contains(t)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const mark = (primary?: boolean) => primary
    ? <Ic name="Star" size={12} style={{ color: 'var(--brand-gold)', flexShrink: 0 }} />
    : <Ic name="Link" size={11} style={{ color: '#94a3b8', flexShrink: 0 }} />;
  if (!people.length) return null;
  const shown = people.slice(0, vis);
  const rem = people.length - vis;
  const toggle = () => {
    if (open) { setOpen(false); return; }
    const cell = (wrapRef.current?.closest('[data-cmpcell]') as HTMLElement | null) || wrapRef.current;
    if (!cell) return;
    const r = cell.getBoundingClientRect();
    setPos({ bottom: window.innerHeight - r.top, left: r.left, width: r.width, maxRows: Math.max(1, Math.floor((r.top - 20) / POP_ROW_H)) });
    setOpen(true);
  };
  return (
    <div ref={wrapRef} style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', color: '#334155', display: 'inline-flex', alignItems: 'center' }}>
        {shown.map((p, i) => (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap', flexShrink: 0 }}>
            {i > 0 && <span style={{ color: '#94a3b8' }}>,&nbsp;</span>}
            {p.primary && <span style={{ display: 'inline-flex', marginRight: 3 }}>{mark(true)}</span>}
            {p.name}
          </span>
        ))}
      </span>
      {rem > 0 && (
        <button onClick={(e) => { e.stopPropagation(); toggle(); }}
          style={{ flexShrink: 0, border: '1px solid', borderColor: open ? 'var(--primary)' : '#d4d4e8', background: open ? 'var(--primary)' : '#fff', color: open ? '#fff' : '#94a3b8', borderRadius: 4, fontSize: 10.5, fontWeight: 600, padding: '1px 6px', cursor: 'pointer', lineHeight: 1.5, fontFamily: "'Open Sans',sans-serif", transition: 'color .12s, border-color .12s' }}
          onMouseEnter={(e) => { if (!open) { e.currentTarget.style.color = 'var(--primary)'; e.currentTarget.style.borderColor = 'var(--primary)'; } }}
          onMouseLeave={(e) => { if (!open) { e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.borderColor = '#d4d4e8'; } }}>+{rem}</button>
      )}
      {open && pos && createPortal((() => {
        const rows = Math.min(people.length, pos.maxRows);
        return (
          <div ref={popRef} style={{ position: 'fixed', bottom: pos.bottom, left: pos.left, width: pos.width, height: rows * POP_ROW_H + 2, background: '#fff', border: '1px solid #d4d4e8', borderRadius: '6px 6px 0 0', boxShadow: '0 -6px 20px rgba(0,0,0,.12)', zIndex: 2200, overflowY: people.length > rows ? 'auto' : 'hidden', fontFamily: "'Open Sans',sans-serif", animation: 'dupPopRise .26s cubic-bezier(.16,.84,.44,1)' }}>
            {people.map((p, i) => (
              <div key={i} style={{ height: POP_ROW_H, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', fontSize: 12, color: '#334155', borderBottom: i < people.length - 1 ? '1px solid #e2e8f0' : 'none' }}>
                <span style={{ width: 15, flexShrink: 0, display: 'inline-flex', justifyContent: 'center' }}>{mark(p.primary)}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{p.name}</span>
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


export default function DuplicateCompare({ group: g, onMerge, busy, initialPrimaryId, onClose, onDismissOne, onDelete }: {
  group: DuplicateGroup;
  onMerge: (survivorId: string, mergeIds: string[], fields: Record<string, unknown>) => void;
  busy: boolean;
  initialPrimaryId?: string; // the survivor picked on the list; modal opens on it
  onClose?: () => void;       // header close (X) — host clears the open group
  // Per-column triage (matches the results list): drop one record as "not a duplicate", or delete it.
  onDismissOne?: (group: DuplicateGroup, id: string) => void;
  onDelete?: (contact: DedupContact) => void;
}) {
  const [primarySel, setPrimarySel] = useState<string | null>(null);
  const [fieldPicks, setFieldPicks] = useState<Record<string, string>>({});
  const [tagOff, setTagOff] = useState<Set<string>>(new Set());       // contact ids whose tags are excluded from the merge union
  const [peopleOff, setPeopleOff] = useState<Set<string>>(new Set()); // contact ids whose members are excluded from the merged roster
  const [hoverCol, setHoverCol] = useState<string | null>(null);      // header being hovered → previews its post-select label/dot
  const [hotCell, setHotCell] = useState<string | null>(null);        // Tags/Contacts cell being hovered → whole-cell hotspot drives its tip
  const [actHover, setActHover] = useState<string | null>(null);      // header triage icons being hovered → suppress the select-preview label

  // Any record can be the survivor — its primary anchors the merged contact's identity.
  const primaryOf = () => primarySel ?? initialPrimaryId ?? suggestSurvivor(g).id;
  const setPrimary = (id: string) => { setPrimarySel(id); setFieldPicks({}); /* reset per-field overrides to the new primary */ };
  const pickField = (fk: string, cid: string) => setFieldPicks((p) => ({ ...p, [fk]: cid }));
  const toggleTagCol = (id: string) => setTagOff((p) => { const s = new Set(p); if (s.has(id)) s.delete(id); else s.add(id); return s; });
  const togglePeopleCol = (id: string) => setPeopleOff((p) => { const s = new Set(p); if (s.has(id)) s.delete(id); else s.add(id); return s; });

  // ── Member-match reconcile ──────────────────────────────────────────────────
  // When a standalone record matches a group MEMBER (not the group's own primary),
  // the real duplicate is that member vs the standalone — NOT the group's primary vs
  // the standalone. matchedMemberOf finds the colliding member; subjectOf then makes
  // each field row compare the SAME person across columns (member Linda vs standalone
  // Linda), while the group's primary (Robert) is shown in its own Primary row. Account
  // fields (Status/Type/Source) always belong to the primary, never to a member.
  const matchVals = new Set<string>(g.matchValues);
  const ACCOUNT_FIELDS = new Set(['status', 'types', 'source']);
  const matchedMemberOf = (c: DedupContact): PersonObj | null => {
    return peopleArr(c).find((p) => {
      if ((p.role || '') === 'Primary') return false;
      const e = normEmail(p.email); const p1 = normPhone(p.phone1); const p2 = normPhone(p.phone2);
      return (!!e && matchVals.has(e)) || (!!p1 && matchVals.has(p1)) || (!!p2 && matchVals.has(p2));
    }) || null;
  };
  const subjectOf = (c: DedupContact): DedupContact => (matchedMemberOf(c) as unknown as DedupContact) || c;
  // Any group merge uses the Primary-row + reconcile layout. subjectOf decides what each
  // column compares: the matched MEMBER when one collided, otherwise the record's own
  // identity (its primary) — which covers a standalone matching the group's PRIMARY.
  const reconcileMode = g.contacts.some((c) => peopleArr(c).length > 0);
  const headName = (c: DedupContact): string => { const pr = peopleArr(c).find((p) => (p.role || '') === 'Primary'); return str(pr?.name) || str(c.name); };

  // Merged people roster: the survivor's primary stays Primary; every other INCLUDED
  // person (from any record, de-duped by email/name) becomes an additional member.
  const buildMergedPeople = (sid: string): PersonObj[] => {
    const survivor = g.contacts.find((c) => c.id === sid);
    if (!survivor) return [];
    const sPeople = peopleArr(survivor);
    const primary: PersonObj = sPeople.find((p) => (p.role || '') === 'Primary')
      || { name: str(survivor.name), email: str(survivor.email), phone1: str(survivor.phone1), role: 'Primary' };
    primary.role = 'Primary';
    const seen = new Set<string>(); const pk = personKey(primary); if (pk) seen.add(pk);
    const additional: PersonObj[] = [];
    for (const c of g.contacts) {
      if (peopleOff.has(c.id)) continue;
      const ppl = peopleArr(c);
      const list: PersonObj[] = ppl.length ? ppl : (c.id === sid ? [] : [{ name: str(c.name), email: str(c.email), phone1: str(c.phone1), role: 'Additional' }]);
      for (const p of list) {
        const k = personKey(p);
        if (k && seen.has(k)) continue;
        if (k) seen.add(k);
        additional.push({ ...p, role: (p.role || '') === 'Primary' ? 'Additional' : (p.role || 'Additional') });
      }
    }
    return [primary, ...additional];
  };

  // Which record's value wins for a pick-field: NONE (deselected) → empty; an
  // explicit override; else the primary (if it has a value); else the first record that does.
  const winnerId = (f: FieldDef): string => {
    const override = fieldPicks[f.key];
    if (override === NONE) return '';
    if (override) return override;
    const pid = primaryOf();
    // Member-match reconcile: default to the SELECTED (primary) column's value, falling back
    // to the other column only when the selected one is empty for this field — like an
    // individual merge. Personal fields read from the matched member (subject); account
    // fields from the record.
    if (reconcileMode && f.kind !== 'union') {
      const rget = (c: DedupContact) => f.get(ACCOUNT_FIELDS.has(f.key) ? c : subjectOf(c));
      const pcol = g.contacts.find((c) => c.id === pid);
      if (pcol && rget(pcol)) return pid;
      const withVal = g.contacts.find((c) => rget(c));
      return withVal ? withVal.id : pid;
    }
    // In a group merge the kept column is the identity — every field comes from the
    // primary; a different person's value never fills the primary's blank (those people
    // fold in as members, keeping their own details there).
    if (g.contacts.some((c) => peopleArr(c).length > 0)) return pid;
    const primary = g.contacts.find((c) => c.id === pid);
    if (primary && f.get(primary)) return pid;
    const withVal = g.contacts.find((c) => f.get(c));
    return withVal ? withVal.id : pid;
  };

  // Reconcile mode roster: the survivor's primary (Robert) stays primary; the matched
  // member is replaced by the field-grid reconciliation of (member + the standalone she
  // duplicates); the survivor's OTHER members ride along. The standalone record itself is
  // merged away (it's in mergeIds). NOTE: the member object carries the reconciled personal
  // fields (incl. ones beyond name/email/phone) — the storage shape is Jeya's merge contract.
  const buildReconciledPeople = (sid: string): PersonObj[] => {
    const survivor = g.contacts.find((c) => c.id === sid);
    if (!survivor) return [];
    const sPeople = peopleArr(survivor);
    const primary: PersonObj = sPeople.find((p) => (p.role || '') === 'Primary')
      || { name: str(survivor.name), email: str(survivor.email), phone1: str(survivor.phone1), role: 'Primary' };
    primary.role = 'Primary';
    const recon: PersonObj = { role: 'Additional' };
    for (const f of FIELDS) {
      if (f.kind === 'union' || ACCOUNT_FIELDS.has(f.key)) continue; // account fields + tags stay with the primary/group
      const w = g.contacts.find((c) => c.id === winnerId(f));
      if (!w) continue;
      const subj = subjectOf(w);
      if (f.mergeFields) Object.assign(recon, f.mergeFields(subj));
      else { const val = f.mergeVal ? f.mergeVal(subj) : f.get(subj); if (val) (recon as Record<string, unknown>)[f.key] = val; }
    }
    const reconK = personKey(recon); const pkPrimary = personKey(primary);
    const seen = new Set<string>([reconK, pkPrimary].filter(Boolean));
    const others: PersonObj[] = [];
    for (const c of g.contacts) {
      if (peopleOff.has(c.id)) continue;
      const ppl = peopleArr(c);
      const list: PersonObj[] = ppl.length ? ppl : (c.id === sid ? [] : [{ name: str(c.name), email: str(c.email), phone1: str(c.phone1), role: 'Additional' }]);
      for (const p of list) {
        const k = personKey(p);
        if (k && seen.has(k)) continue; // skips the survivor's primary + the reconciled member (both in `seen`)
        if (k) seen.add(k);
        others.push({ ...p, role: (p.role || '') === 'Primary' ? 'Additional' : (p.role || 'Additional') }); // a non-survivor primary (e.g. Robert if Linda is promoted) demotes to a member
      }
    }
    // If the chosen primary IS the reconciled person (she was promoted to head), don't also
    // list her as a member.
    return reconK && reconK !== pkPrimary ? [primary, recon, ...others] : [primary, ...others];
  };

  const handleMerge = () => {
    const sid = primaryOf();
    const mergeIds = g.contacts.map((c) => c.id).filter((id) => id !== sid);
    if (!mergeIds.length) return;
    // Resolved field values to set on the survivor (sent to the backend merge).
    const fields: Record<string, unknown> = {};
    const survivor = g.contacts.find((c) => c.id === sid);
    for (const f of FIELDS) {
      if (f.kind === 'union') {
        // Union tags across the kept (non-excluded) records.
        const u = Array.from(new Set(g.contacts.filter((c) => !tagOff.has(c.id)).flatMap((c) => f.getArr!(c)))).filter(Boolean);
        if (u.length) fields[f.mergeKey ?? f.key] = u; // tags → tag_labels (the DB column)
      } else if (reconcileMode && survivor) {
        // Account/group fields are selectable → take the chosen column's value. Personal
        // fields: when the survivor is the group HEAD they stay the head's own (the grid
        // reconciles the MEMBER → fields.people below); when the survivor IS the reconciled
        // person (promoted to head), its identity comes from the grid picks.
        const win = g.contacts.find((c) => c.id === winnerId(f));
        const src: DedupContact | null = ACCOUNT_FIELDS.has(f.key)
          ? (win || null)
          : (matchedMemberOf(survivor) ? survivor : (win ? subjectOf(win) : null));
        if (f.kind === 'pickset') fields[f.key] = src ? f.getArr!(src) : [];
        else if (f.mergeFields) Object.assign(fields, src ? f.mergeFields(src) : { address: '', city: '', state: '', zip: '' });
        else fields[f.key] = src ? (f.mergeVal ? f.mergeVal(src) : f.get(src)) : '';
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
    // Birthday is a DATE on the backend — send null (not '') when empty so the .NET DateOnly
    // handler doesn't choke on an empty string.
    if (fields.birthday === '') fields.birthday = null;
    // Curated members → set the survivor's people roster (only when the result is multi-person).
    const mergedPeople = reconcileMode ? buildReconciledPeople(sid) : buildMergedPeople(sid);
    if (mergedPeople.length > 1) fields.people = mergedPeople;
    onMerge(sid, mergeIds, fields);
  };

  const pid = primaryOf();
  const cols = g.contacts;
  // Whether the MERGE RESULT is actually multi-person, given the current selections. This
  // flips to false if the user deselects all the additional contacts — so the kept column's
  // title + glyph drop back to the individual treatment ("Keep contact", a check).
  const resultIsGroup = (reconcileMode ? buildReconciledPeople(pid) : buildMergedPeople(pid)).length > 1;
  // Field-value record for a column: in reconcile mode personal fields read from the
  // matched member (subject); account fields + everything else read from the record.
  const recOf = (c: DedupContact, key: string): DedupContact => (reconcileMode && !ACCOUNT_FIELDS.has(key)) ? subjectOf(c) : c;
  const visibleFields = FIELDS.filter((f) => f.kind === 'union'
    ? cols.some((c) => f.getArr!(c).length)
    : cols.some((c) => f.get(recOf(c, f.key))));
  // Each contact column has a readable MIN width (220px); past what fits, the grid scrolls
  // horizontally rather than cramming — so a group with many contacts stays usable.
  const gridCols = `150px repeat(${cols.length}, minmax(220px, 1fr))`;
  const SEP = '1px solid #e2e8f0'; // grid dividers (matches the rest)
  // Exact fields that collided (from the matcher) → accented in the first
  // column. Per-field, so an empty Phone 2 never shows a false "match".
  const matched = new Set<string>(g.matchedFields);
  // isMatchVal — does this record's value collide (painted amber)? matchVals defined above.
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
    <div style={{ width: '100%', boxSizing: 'border-box', borderRadius: 12, overflow: 'hidden', background: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,.2)' }}>
      {/* Standard modal header — purple bar + merge icon + title + close X. */}
      <div style={{ background: 'var(--primary)', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 8, WebkitFontSmoothing: 'antialiased' }}>
        <Ic name="Layers" size={18} style={{ color: '#fff' }} />
        <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Merge Contacts</span>
        {onClose && (
          <div onClick={onClose} style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}><Ic name="X" size={15} /></div>
        )}
      </div>
      {/* Comparison grid — confidence + matched-field cues live in the first column */}
      <div style={{ display: 'grid', gridTemplateColumns: gridCols, width: '100%', boxSizing: 'border-box', overflowX: 'auto', fontSize: 11.5, color: '#334155', paddingLeft: 1 }}>
        {/* Header row — corner = Duplicate/Possible chip; each column = Keep / Remove toggle + open icon */}
        <div style={{ borderBottom: SEP, padding: '13px 12px 11px', display: 'flex', alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: 'var(--warning)' }}>{g.confidence === 'high' ? 'Duplicate' : 'Possible duplicate'}</span>
        </div>
        {cols.map((c) => {
          const keep = c.id === pid;
          const isGrp = isContactGroup(c);
          // The selected column's label + glyph reflect the ACTUAL result (resultIsGroup): if all
          // additional contacts are deselected it drops back to the individual treatment.
          const keepLabel = resultIsGroup ? (isGrp ? 'Keep contact group' : 'Create contact group') : 'Keep contact';
          const hovered = hoverCol === c.id;
          // Non-primary columns carry per-column triage (Ban + Trash, same as the list) — bare grey
          // icons shown at all times. On column hover the label previews what selecting it would read
          // (post-select), in the same grey — but NOT while hovering the icons (that's triage, not select).
          const showActions = !keep && !!(onDismissOne || onDelete);
          const showPreview = hovered && actHover !== c.id;
          const previewLabel = isGrp ? 'Keep contact group' : (reconcileMode ? 'Create contact group' : 'Keep contact');
          const labelText = keep ? keepLabel : (showPreview ? previewLabel : (isGrp ? 'Remove contact group' : 'Remove contact'));
          return (
            <label key={c.id} className={`dup-cmp-hot${actHover === c.id ? ' noselhov' : ''}`} onMouseEnter={() => setHoverCol(c.id)} onMouseLeave={() => setHoverCol((h) => (h === c.id ? null : h))} style={{ position: 'relative', borderBottom: SEP, borderLeft: SEP, padding: '13px 12px 11px', cursor: 'pointer', background: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="radio" name={`pri-${g.key}`} checked={keep} onChange={() => setPrimary(c.id)} style={{ position: 'absolute', opacity: 0, width: 0, height: 0 }} />
              {/* Selected: filled purple dot — the people glyph when the result is multi-person, else a check. */}
              <span aria-hidden className={keep ? undefined : 'dup-cmp-dot'} style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${keep ? 'var(--primary)' : '#cbd5e1'}`, background: keep ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                {keep && (resultIsGroup
                  ? <svg width="10" height="10" viewBox="0 0 24 24" fill="#fff" aria-hidden><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" /></svg>
                  : <Ic name="Check" size={9} strokeWidth={2.5} style={{ color: '#fff' }} />)}
              </span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, letterSpacing: '.3px', textTransform: 'uppercase', color: keep ? 'var(--primary)' : '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{labelText}</span>
              {showActions && (
                // Bare grey icons (Grid-pipeline style) anchored right; a white gradient lets the long
                // title slide UNDER them. The whole layer is the triage hover-zone, and it starts a touch
                // LEFT of the cancel icon — so moving toward the icons suppresses the select preview +
                // circle hover BEFORE the cursor reaches them (no flash). A click on the gradient padding
                // still bubbles to the label → selects; only the buttons stop it. Icons fill purple/red.
                <span onMouseEnter={() => setActHover(c.id)} onMouseLeave={() => setActHover((h) => (h === c.id ? null : h))} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, display: 'flex', alignItems: 'center', gap: 1, paddingLeft: 11, paddingRight: 8, background: 'linear-gradient(90deg, transparent, #fff 45%)' }}>
                  <Tip text="Not Duplicate · Keep Contact" pos="top" portal>
                    <button className="dup-cmp-act" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDismissOne?.(g, c.id); }}><Ic name="Ban" size={12} style={{ display: 'block', transform: 'translateY(1px)' }} /></button>
                  </Tip>
                  <Tip text="Delete Contact" pos="top" portal>
                    <button className="dup-cmp-act dup-cmp-act-danger" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete?.(c); }}><Ic name="Trash" size={13} style={{ display: 'block' }} /></button>
                  </Tip>
                </span>
              )}
            </label>
          );
        })}

        {/* Primary row (reconcile mode) — the group's head sits here, separate from the
            field grid below (which reconciles the duplicated member). Picking a column as
            primary is done with the toggle above; this row shows who that head is. */}
        {reconcileMode && (
          <div style={{ display: 'contents' }}>
            <div style={{ padding: '10px 12px', borderBottom: SEP, borderLeft: '3px solid transparent', display: 'flex', alignItems: 'center' }}>
              <span style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.3px', color: SUB }}>Primary</span>
            </div>
            {cols.map((c) => {
              const keep = c.id === pid;
              // Every GROUP column shows its head with the SAME ★ + text colour (it's that
              // group's primary contact, for reference); the selected column is set apart only
              // by its tinted background. A non-selected individual has no separate primary →
              // blank (an individual only appears here once it's the chosen primary).
              const isGrp = isContactGroup(c);
              const showHead = keep || isGrp;
              return (
                <div key={c.id} data-cmpcell style={{ padding: '9px 12px', borderBottom: SEP, borderLeft: SEP, background: keep ? 'rgba(var(--primary-rgb),.06)' : '#fff', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  {showHead ? (
                    <><Tip text="Primary Contact" pos="top" wrapStyle={{ flexShrink: 0, display: 'inline-flex' }}><span style={{ display: 'inline-flex' }}><Ic name="Star" size={16} style={{ color: 'var(--brand-gold)' }} /></span></Tip><OverflowVal text={headName(c)} color="#334155" /></>
                  ) : (
                    <span style={{ width: 15, flexShrink: 0 }} />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Field rows — Name first; matched fields accented in the first column */}
        {visibleFields.map((f) => {
          const isMatched = matched.has(f.key);
          const labelCell = (
            <div style={{ padding: '10px 12px', borderBottom: SEP, borderLeft: `3px solid ${isMatched ? AMBER : 'transparent'}`, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.3px', color: isMatched ? AMBER : SUB }}>{f.label}</span>
              {isMatched && <Tip text="This field matched — why these are flagged as duplicates" pos="top" wrapStyle={{ marginLeft: 'auto', display: 'inline-flex' }}><span style={{ display: 'inline-flex', color: AMBER }}><Ic name="Copy" size={13} /></span></Tip>}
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
                  const interactive = tags.length > 0;
                  const key = 'tag-' + c.id;
                  return (
                    // Whole cell is the hotspot (hand + click toggles the column's tags + tip on hover);
                    // the "+N" still opens its popover (stopPropagation).
                    <div key={c.id} data-cmpcell className={interactive ? 'dup-cmp-hot' : undefined}
                      onMouseEnter={interactive ? () => setHotCell(key) : undefined}
                      onMouseLeave={interactive ? () => setHotCell((h) => (h === key ? null : h)) : undefined}
                      onClick={interactive ? () => toggleTagCol(c.id) : undefined}
                      style={{ padding: '9px 12px', borderBottom: SEP, borderLeft: SEP, display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, cursor: interactive ? 'pointer' : 'default' }}>
                      {tags.length ? (
                        <>
                          <Tip text={on ? 'Remove All Tags' : 'Merge All Tags'} pos="top" open={hotCell === key} wrapStyle={{ flexShrink: 0 }}>
                            <span className={on ? undefined : 'dup-cmp-dot'} style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${on ? 'var(--primary)' : '#cbd5e1'}`, background: on ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                              {on
                                ? <Ic name="Check" size={9} strokeWidth={2.5} style={{ color: '#fff' }} />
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
                        <span style={{ width: 15, flexShrink: 0 }} />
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
                const rc = recOf(c, f.key); // reconcile: personal fields read from the matched member, not the group's primary
                const v = f.get(rc);
                const isWin = c.id === win && !!v;
                // Every field is pickable and consistent — personal fields compare the SAME
                // person across columns (the matched member, or each record's own identity);
                // account fields compare the two records. The Primary row + subject swap keep
                // it unambiguous, so nothing is locked.
                const clickable = !!v; // click to select as winner, or click the selected one again to drop the field
                const onPick = () => { if (!isWin) pickField(f.key, c.id); else if (f.key !== 'name') pickField(f.key, NONE); };
                const valColor = dropped ? '#cbd5e1' : isMatchVal(rc, f.key) ? AMBER : '#334155';
                return (
                  <div key={c.id} data-cmpcell className={clickable ? 'dup-cmp-hot' : undefined} onClick={clickable ? onPick : undefined}
                    style={{ padding: '9px 12px', borderBottom: SEP, borderLeft: SEP, background: isWin ? 'rgba(var(--primary-rgb),.06)' : '#fff', cursor: clickable ? 'pointer' : 'default', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {clickable
                      ? <span className={isWin ? undefined : 'dup-cmp-dot'} style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${isWin ? 'var(--primary)' : '#cbd5e1'}`, background: isWin ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{isWin && <Ic name="Check" size={9} strokeWidth={2.5} style={{ color: '#fff' }} />}</span>
                      : <span style={{ width: 15, flexShrink: 0 }} />}
                    {f.key === 'types' ? (() => {
                      const tv = [...f.getArr!(rc)].sort((a, b) => a.localeCompare(b));
                      return <OverflowVal text={tv.join(', ')} color={dropped ? '#cbd5e1' : '#334155'} strike={!!(v && dropped)} tipNode={<>{tv.map((t) => <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 0' }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: '#c2c8d2', flexShrink: 0 }} />{t}</div>)}</>} />;
                    })() : <OverflowVal text={v} color={valColor} strike={!!(v && dropped)} />}
                  </div>
                );
              })}
            </div>
          );
        })}
        {/* Contacts row — curate which members merge in (per column, like Tags). The
            survivor's primary is the identity; everyone else is an additional member. */}
        {cols.some((c) => peopleArr(c).length > 0) && (() => {
          const survivor = cols.find((c) => c.id === pid);
          const sPeople = survivor ? peopleArr(survivor) : [];
          const survPrimary = sPeople.find((p) => (p.role || '') === 'Primary') || { name: str(survivor?.name), email: str(survivor?.email) };
          const primKey = personKey(survPrimary);
          // In reconcile mode the matched member is reconciled in the field grid above, so keep
          // her out of the Contacts roster here (otherwise she'd show twice).
          const reconKey = (reconcileMode && survivor) ? personKey((matchedMemberOf(survivor) as { email?: string; name?: string }) || {}) : '';
          const toItem = (p: PersonObj): PersonItem => ({ name: str(p.name) });
          // The primary lives in the Name row (★). Here we list only the ADDITIONAL members.
          // Survivor's column → its own members (its primary excluded — that's the ★).
          // Other columns → all their people (their primary demotes to a member), minus
          // whoever is the survivor's primary (de-duped).
          const colPeople = (c: DedupContact): PersonItem[] => {
            const ppl = peopleArr(c);
            const drop = (p: PersonObj) => (!!reconKey && personKey(p) === reconKey); // matched member is shown in the grid above
            if (c.id === pid) {
              return ppl.filter((p) => (p.role || '') !== 'Primary' && !drop(p)).map(toItem).filter((p) => p.name);
            }
            const list: PersonObj[] = ppl.length ? ppl : [{ name: str(c.name), email: str(c.email), phone1: str(c.phone1), phone2: str(c.phone2) }];
            return list.filter((p) => personKey(p) !== primKey && !drop(p)).map(toItem).filter((p) => p.name);
          };
          // Keep the survivor a group: at least one additional-contact SET must stay selected,
          // so a group can't be stripped down to a bare individual. The last selected set locks on.
          const colsWithPeople = cols.filter((cc) => colPeople(cc).length > 0);
          const selectedSets = colsWithPeople.filter((cc) => !peopleOff.has(cc.id)).length;
          return (
            <div style={{ display: 'contents' }}>
              <div style={{ padding: '10px 12px', borderBottom: SEP, borderLeft: '3px solid transparent', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.3px', color: SUB }}>Contacts</span>
              </div>
              {cols.map((c) => {
                const ppl = colPeople(c);
                const on = !peopleOff.has(c.id);
                const lastSet = on && selectedSets <= 1; // the last selected set can't be turned off
                const interactive = ppl.length > 0;
                const key = 'ct-' + c.id;
                return (
                  // Whole cell is the hotspot (hand cursor + click toggles + tip on hover) so you
                  // don't have to aim at the circle. The "+N" still opens its popover (stopPropagation).
                  <div key={c.id} data-cmpcell className={interactive ? 'dup-cmp-hot' : undefined}
                    onMouseEnter={interactive ? () => setHotCell(key) : undefined}
                    onMouseLeave={interactive ? () => setHotCell((h) => (h === key ? null : h)) : undefined}
                    onClick={interactive && !lastSet ? () => togglePeopleCol(c.id) : undefined}
                    style={{ padding: '9px 12px', borderBottom: SEP, borderLeft: SEP, display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, cursor: interactive ? (lastSet ? 'default' : 'pointer') : 'default' }}>
                    {ppl.length ? (
                      <>
                        <Tip text={lastSet ? 'One Selection Required' : (on ? 'Remove All Contacts' : 'Merge All Contacts')} pos="top" open={hotCell === key} wrapStyle={{ flexShrink: 0 }}>
                          <span className={on ? undefined : 'dup-cmp-dot'} style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${on ? 'var(--primary)' : '#cbd5e1'}`, background: on ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                            {on
                              ? <Ic name="Check" size={9} strokeWidth={2.5} style={{ color: '#fff' }} />
                              : <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="3" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>}
                          </span>
                        </Tip>
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', opacity: on ? 1 : .4 }}>
                          <PeopleOverflow people={ppl} />
                        </div>
                      </>
                    ) : (
                      <span style={{ width: 15, flexShrink: 0 }} />
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* Footer — a single focused action. (Per-record "not a duplicate" + delete now live on
          the columns; the footer no longer carries a whole-group Keep.) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '13px 20px', borderTop: SEP, background: '#eef1f6' }}>
        <Tip text="Merge Selected Fields Into One Contact" pos="top">
          <button onClick={handleMerge} disabled={busy} style={{ ...footerBtn, cursor: busy ? 'default' : 'pointer', opacity: busy ? .6 : 1 }} onMouseEnter={(e) => { if (!busy) hoverPrimary(e); }} onMouseLeave={hoverReset}>{busy ? 'Merging…' : 'Merge'}</button>
        </Tip>
      </div>
    </div>
  );
}
