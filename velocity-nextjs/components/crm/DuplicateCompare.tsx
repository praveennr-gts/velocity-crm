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
import { useState } from 'react';
import { suggestSurvivor, normEmail, normPhone, normName, normCompany, type DedupContact, type DuplicateGroup } from '@/lib/crm/dedup';
import { Ic } from '@/components/crm/Ic';

const NONE = '__none__'; // fieldPicks sentinel: field deselected → empty in the merge

const str = (v: unknown): string => (v || v === 0 ? String(v) : '');
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
// Format an ISO birthday (YYYY-MM-DD) as MM/DD/YY — same as the contact form.
const fmtBday = (v: string) => { const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[2] + '/' + m[3] + '/' + m[1].slice(2) : v; };

// 'pick' = single value, one winner. 'pickset' = a multi-value set kept as a
// whole from ONE record (Type — small/defined). 'union' = per-value multi-select
// across records (Tags — open-ended, keep any).
type FieldDef = { key: string; label: string; kind: 'pick' | 'pickset' | 'union'; get: (c: DedupContact) => string; getArr?: (c: DedupContact) => string[] };
const addressOf = (c: DedupContact) => ['address', 'city', 'state', 'zip'].map((k) => str((c as Record<string, unknown>)[k])).filter(Boolean).join(', ');
// Row order follows the new-contact modal (identity → connect), then the
// classification fields (Status, Type, Source, Tags) grouped at the bottom.
const FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', kind: 'pick', get: (c) => str(c.name) },
  { key: 'company', label: 'Company', kind: 'pick', get: (c) => str(c.company) },
  { key: 'title', label: 'Title', kind: 'pick', get: (c) => str((c as Record<string, unknown>).title) },
  { key: 'birthday', label: 'Birthday', kind: 'pick', get: (c) => fmtBday(str((c as Record<string, unknown>).birthday)) },
  { key: 'phone1', label: 'Phone 1', kind: 'pick', get: (c) => str(c.phone1) },
  { key: 'phone2', label: 'Phone 2', kind: 'pick', get: (c) => str(c.phone2) },
  { key: 'email', label: 'Email', kind: 'pick', get: (c) => str(c.email) },
  { key: 'social', label: 'Social', kind: 'pick', get: (c) => str((c as Record<string, unknown>).social) },
  { key: 'address', label: 'Address', kind: 'pick', get: (c) => addressOf(c) },
  { key: 'status', label: 'Status', kind: 'pick', get: (c) => str((c as Record<string, unknown>).status) },
  { key: 'types', label: 'Type', kind: 'pickset', get: (c) => arr((c as Record<string, unknown>).types).join(', '), getArr: (c) => arr((c as Record<string, unknown>).types) },
  { key: 'source', label: 'Source', kind: 'pick', get: (c) => str((c as Record<string, unknown>).source) },
  { key: 'tags', label: 'Tags', kind: 'union', get: () => '', getArr: (c) => arr((c as Record<string, unknown>).tags) },
];

const SUB = '#94a3b8';

export default function DuplicateCompare({ group: g, onMerge, onDismiss, busy, initialPrimaryId }: {
  group: DuplicateGroup;
  onMerge: (survivorId: string, mergeIds: string[], fields: Record<string, unknown>) => void;
  onDismiss: (group: DuplicateGroup) => void;
  busy: boolean;
  initialPrimaryId?: string; // the survivor picked on the list; modal opens on it
}) {
  const [primarySel, setPrimarySel] = useState<string | null>(null);
  const [fieldPicks, setFieldPicks] = useState<Record<string, string>>({});
  const [excluded, setExcluded] = useState<Set<string>>(new Set()); // 'fieldKey::value' tags/types dropped from the merge

  const primaryOf = () => primarySel ?? initialPrimaryId ?? suggestSurvivor(g).id;
  const setPrimary = (id: string) => { setPrimarySel(id); setFieldPicks({}); /* reset per-field overrides to the new primary */ };
  const pickField = (fk: string, cid: string) => setFieldPicks((p) => ({ ...p, [fk]: cid }));
  const isExcluded = (fk: string, val: string) => excluded.has(fk + '::' + val);
  const toggleTag = (fk: string, val: string) => setExcluded((p) => { const s = new Set(p); const k = fk + '::' + val; if (s.has(k)) s.delete(k); else s.add(k); return s; });
  const openRecord = (c: DedupContact) => { if (!String(c.id).startsWith('demo-')) window.open('/contacts/' + c.id, '_blank', 'noopener'); };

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
        const u = Array.from(new Set(g.contacts.flatMap((c) => f.getArr!(c)))).filter((v) => !isExcluded(f.key, v));
        if (u.length) fields[f.key] = u;
      } else if (f.kind === 'pickset') {
        const win = g.contacts.find((c) => c.id === winnerId(f));
        fields[f.key] = win ? f.getArr!(win) : []; // chosen record's whole set (or [] when dropped)
      } else {
        // Send the resolved value, incl. '' when the agent deselected the field
        // (a drop clears the survivor's value). Name can't be dropped (identity).
        const win = g.contacts.find((c) => c.id === winnerId(f));
        fields[f.key] = win ? f.get(win) : '';
      }
    }
    onMerge(sid, mergeIds, fields);
  };

  const pid = primaryOf();
  const cols = g.contacts;
  const visibleFields = FIELDS.filter((f) => f.kind === 'union'
    ? cols.some((c) => f.getArr!(c).length)
    : cols.some((c) => f.get(c)));
  const gridCols = `150px repeat(${cols.length}, minmax(0, 1fr))`;
  const SEP = '1px solid #e2e8f0'; // visible on the lavender winner tint (matches the calendar grid)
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
  const footerBtn: React.CSSProperties = { height: 32, minWidth: 104, padding: '0 16px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase', color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s', whiteSpace: 'nowrap' };
  const hoverPrimary = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; };
  const hoverReset = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; };

  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', background: '#fff' }}>
      {/* Comparison grid — no header bar; confidence + matched-field cues live in the first column */}
      <div style={{ display: 'grid', gridTemplateColumns: gridCols, fontSize: 12.5, color: '#334155' }}>
        {/* Header row — corner = Duplicate/Possible chip; each column = Keep / Remove toggle + open icon */}
        <div style={{ borderBottom: SEP, padding: '12px', display: 'flex', alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: g.confidence === 'high' ? 'var(--primary)' : 'var(--amber-800)' }}>{g.confidence === 'high' ? 'Duplicate' : 'Possible duplicate'}</span>
        </div>
        {cols.map((c) => {
          const keep = c.id === pid;
          return (
            <label key={c.id} style={{ borderBottom: SEP, borderLeft: SEP, padding: '12px', cursor: 'pointer', background: keep ? 'rgba(var(--primary-rgb),.05)' : '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="radio" name={`pri-${g.key}`} checked={keep} onChange={() => setPrimary(c.id)} style={{ position: 'absolute', opacity: 0, width: 0, height: 0 }} />
              <span aria-hidden style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${keep ? 'var(--primary)' : '#cbd5e1'}`, background: keep ? 'var(--primary)' : '#fff' }} />
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: keep ? 'var(--primary)' : '#94a3b8' }}>{keep ? 'Keep this contact' : 'Remove this contact'}</span>
              {!String(c.id).startsWith('demo-') && (
                <button title="Open contact in a new tab" onClick={(e) => { e.preventDefault(); e.stopPropagation(); openRecord(c); }} style={{ marginLeft: 'auto', display: 'inline-flex', border: 'none', background: 'transparent', padding: 2, cursor: 'pointer', color: '#94a3b8' }}><Ic name="ExternalLink" size={13} /></button>
              )}
            </label>
          );
        })}

        {/* Field rows — Name first; matched fields accented in the first column */}
        {visibleFields.map((f) => {
          const isMatched = matched.has(f.key);
          const labelCell = (
            <div style={{ padding: '10px 12px', borderBottom: SEP, borderLeft: `3px solid ${isMatched ? 'var(--primary)' : 'transparent'}`, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.3px', color: isMatched ? 'var(--primary)' : SUB }}>{f.label}</span>
              {isMatched && <span title="This field matched — why these are flagged as duplicates" style={{ marginLeft: 'auto', display: 'inline-flex', color: 'var(--primary)' }}><Ic name="Copy" size={13} /></span>}
            </div>
          );
          if (f.kind === 'union') {
            // Per-column like every other row; each tag has the same circle
            // select (filled = kept). Multi-select (a record can keep several);
            // exclusion is by VALUE, so the same tag in two columns toggles together.
            return (
              <div key={f.key} style={{ display: 'contents' }}>
                {labelCell}
                {cols.map((c) => {
                  const tags = f.getArr!(c);
                  return (
                    <div key={c.id} style={{ padding: '9px 12px', borderBottom: SEP, borderLeft: SEP, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start', minWidth: 0 }}>
                      {tags.length ? tags.map((t) => {
                        const ex = isExcluded(f.key, t);
                        return (
                          <span key={t} onClick={() => toggleTag(f.key, t)} title={ex ? 'Excluded — click to keep' : 'Kept — click to exclude'} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' }}>
                            <span style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${ex ? '#cbd5e1' : 'var(--primary)'}`, background: ex ? '#fff' : 'var(--primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{!ex && <Ic name="Check" size={9} style={{ color: '#fff' }} />}</span>
                            <span style={{ fontSize: 12.5, color: ex ? '#cbd5e1' : '#334155', textDecoration: ex ? 'line-through' : 'none' }}>{t}</span>
                          </span>
                        );
                      }) : null}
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
              {cols.map((c) => {
                const v = f.get(c);
                const isWin = c.id === win && !!v;
                const clickable = !!v; // click to select as winner, or click the selected one again to drop the field
                const onPick = () => { if (!isWin) pickField(f.key, c.id); else if (f.key !== 'name') pickField(f.key, NONE); };
                return (
                  <div key={c.id} onClick={clickable ? onPick : undefined}
                    style={{ padding: '9px 12px', borderBottom: SEP, borderLeft: SEP, background: isWin ? 'rgba(var(--primary-rgb),.06)' : '#fff', cursor: clickable ? 'pointer' : 'default', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {clickable
                      ? <span style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${isWin ? 'var(--primary)' : '#cbd5e1'}`, background: isWin ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{isWin && <Ic name="Check" size={9} style={{ color: '#fff' }} />}</span>
                      : <span style={{ width: 15, flexShrink: 0 }} />}
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: isMatchVal(c, f.key) ? 600 : 400, color: dropped ? '#cbd5e1' : isMatchVal(c, f.key) ? 'var(--primary)' : '#334155', textDecoration: v && dropped ? 'line-through' : 'none' }}>{v}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Footer — review-and-confirm: the merge note doubles as the confirmation. */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9, padding: '13px 20px', borderTop: SEP, background: '#eef1f6' }}>
        <span style={{ fontSize: 11.5, color: SUB, textAlign: 'center' }}>Keeps the selected contact and folds the {g.contacts.length - 1} other{g.contacts.length - 1 !== 1 ? 's' : ''} into it. This can&apos;t be undone.</span>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <button title="These aren't duplicates — keep both contacts" onClick={() => onDismiss(g)} disabled={busy} style={footerBtn} onMouseEnter={hoverPrimary} onMouseLeave={hoverReset}>Not duplicates</button>
          <button onClick={handleMerge} disabled={busy} style={{ ...footerBtn, cursor: busy ? 'default' : 'pointer', opacity: busy ? .6 : 1 }} onMouseEnter={(e) => { if (!busy) hoverPrimary(e); }} onMouseLeave={hoverReset}>{busy ? 'Merging…' : 'Merge'}</button>
        </div>
      </div>
    </div>
  );
}
