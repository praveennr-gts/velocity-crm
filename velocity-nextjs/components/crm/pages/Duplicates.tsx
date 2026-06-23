"use client";
// Duplicates — full-page workspace for finding and merging duplicate contacts
// (route /contacts/duplicates, from the Contacts menu under Recycle Bin).
//
// Best-in-class merge UX (Salesforce / Zoho model): for each duplicate GROUP, a
// field-by-field comparison — fields as rows, the duplicate records as columns.
// Pick which record is KEPT (primary) via the toggle atop each column; for any
// field, click a value's dot to make it win — or click the selected dot again to
// DROP the field (left empty in the merge). Type/Tags are a combined, toggleable
// chip set (all kept unless you click to exclude). The first column carries the
// cues: a Likely/Possible chip in the corner and the matched field(s) accented.
//
// Scope: INDIVIDUAL contacts. Contact groups (households) are out of scope here.
//
// Detection is client-side + pure (lib/crm/dedup). The merge is delegated to the
// backend (POST /contacts/:id/merge — docs/features/contact-dedup.md); until that
// lands, Merge shows a notice and detection/review are fully usable. View a
// populated page via the empty-state button (or ?demo=1).
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { vApi } from '@/lib/crm/client';
import { findDuplicateGroups, suggestSurvivor, normEmail, normPhone, normName, normCompany, type DedupContact, type DuplicateGroup } from '@/lib/crm/dedup';
import { getDedupDismissed, addDedupDismissed } from '@/lib/crm/dedupDismissed';
import { Ic } from '@/components/crm/Ic';

const MERGE_ENABLED = false; // flips true once POST /contacts/:id/merge is live
const NONE = '__none__';     // fieldPicks sentinel: field deselected → empty in the merge

const DEMO: DedupContact[] = [
  // Group 1 — same email (high confidence); every field differs so the picker shows.
  { id: 'demo-1', name: 'Jonathan Carter', email: 'jcarter@gmail.com', phone1: '(415) 555-0101', phone2: '(415) 555-7777', social: 'linkedin.com/in/jcarter', company: 'Carter Realty', title: 'Owner', address: '12 Oak St', city: 'San Francisco', state: 'CA', zip: '94110', birthday: '1980-05-14', status: 'Warm', source: 'Zillow', types: ['Buyer'], tags: ['VIP'] },
  { id: 'demo-2', name: 'Jon Carter', email: 'jcarter@gmail.com', phone1: '415-555-9988', phone2: '', social: '', company: 'Carter Realty Group', title: 'Principal', address: '12 Oak Street', city: 'San Francisco', state: 'CA', zip: '94110', birthday: '', status: 'Hot', source: 'Referral', types: ['Investor'], tags: ['Sphere'] },
  // Group 2 — same phone (high confidence); birthday matches (no pick), phone2 only on one (auto-fills).
  { id: 'demo-3', name: 'Maria Lopez', email: 'maria.lopez@example.com', phone1: '(212) 555-0144', phone2: '', social: '@marialopez', company: 'Lopez & Co', title: 'Agent', address: '88 5th Ave', city: 'New York', state: 'NY', zip: '10011', birthday: '1990-09-02', status: 'Hot', source: 'Open House', types: ['Seller'], tags: ['Renter'] },
  { id: 'demo-4', name: 'Maria Lopez', email: 'mlopez@lopezgroup.com', phone1: '+1 212 555 0144', phone2: '(212) 555-2222', social: 'linkedin.com/in/marialopez', company: 'Lopez Group', title: 'Broker', address: '88 Fifth Avenue', city: 'New York', state: 'NY', zip: '10011', birthday: '1990-09-02', status: 'Warm', source: 'Website', types: ['Seller', 'Landlord'], tags: ['VIP'] },
  // Group 3 — CROSS-FIELD phone match: demo-5's Phone 1 == demo-6's Phone 2.
  // Different names/emails, so phone is the only signal; BOTH phone rows flag MATCH.
  { id: 'demo-5', name: 'Robert Chen', email: 'rchen@acme.com', phone1: '(305) 555-8800', phone2: '(305) 555-1212', social: 'linkedin.com/in/robertchen', company: 'Acme Holdings', title: 'Director', address: '500 Biscayne Blvd', city: 'Miami', state: 'FL', zip: '33132', birthday: '1975-03-21', status: 'Warm', source: 'Referral', types: ['Buyer'], tags: ['Investor'] },
  { id: 'demo-6', name: 'Bob Chen', email: 'bob@chenco.com', phone1: '', phone2: '305-555-8800', social: '', company: 'Chen & Co', title: 'Managing Partner', address: '500 Biscayne Boulevard', city: 'Miami', state: 'FL', zip: '33132', birthday: '', status: 'Hot', source: 'Cold Call', types: ['Buyer', 'Investor'], tags: ['VIP', 'Sphere'] },
  // Group 4 — NAME + COMPANY only (low confidence → 'Possible duplicate'):
  // same name and employer, but different email and phone.
  { id: 'demo-7', name: 'Sarah Kim', email: 'sarah.kim@pinnacle.com', phone1: '(206) 555-3000', phone2: '', social: '', company: 'Pinnacle Realty', title: 'Agent', address: '700 Pike St', city: 'Seattle', state: 'WA', zip: '98101', birthday: '1988-11-30', status: 'Warm', source: 'Website', types: ['Seller'], tags: ['Sphere'] },
  { id: 'demo-8', name: 'Sarah Kim', email: 'skim@gmail.com', phone1: '(206) 555-9999', phone2: '', social: '@sarahkim', company: 'Pinnacle Realty', title: 'Listing Agent', address: '700 Pike Street', city: 'Seattle', state: 'WA', zip: '98101', birthday: '', status: 'Hot', source: 'Referral', types: ['Seller', 'Buyer'], tags: ['VIP'] },
];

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

export default function Duplicates() {
  const router = useRouter();
  const sp = useSearchParams();
  const demo = sp.get('demo') === '1';
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['contacts', 'list', 'dedup'],
    queryFn: async () => {
      const r = await vApi.getContacts({ from: 0, to: 1000 });
      return ((r as { items?: DedupContact[] }).items ?? []) as DedupContact[];
    },
    staleTime: 30_000,
  });
  // INDIVIDUALS only — contact groups (households) are out of scope this pass.
  const contacts = useMemo(() => {
    const base = demo ? [...(data ?? []), ...DEMO] : (data ?? []);
    return base.filter((c: DedupContact) => !((c as { people?: unknown[] }).people?.length));
  }, [data, demo]);
  const allGroups = useMemo(() => findDuplicateGroups(contacts), [contacts]);

  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [primarySel, setPrimarySel] = useState<Record<string, string>>({});
  const [fieldPicks, setFieldPicks] = useState<Record<string, Record<string, string>>>({});
  const [excluded, setExcluded] = useState<Record<string, Set<string>>>({}); // groupKey → 'fieldKey::value' tags/types dropped from the merge
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>('');
  const groups = allGroups.filter((g) => !dismissed.has(g.key));

  // Load persisted "Not duplicates" decisions after mount (avoids SSR/localStorage mismatch).
  useEffect(() => { setDismissed(getDedupDismissed()); }, []);

  const primaryOf = (g: DuplicateGroup) => primarySel[g.key] ?? suggestSurvivor(g).id;
  const dismiss = (key: string) => { addDedupDismissed(key); setDismissed((p) => new Set(p).add(key)); };
  const setPrimary = (g: DuplicateGroup, id: string) => {
    setPrimarySel((p) => ({ ...p, [g.key]: id }));
    setFieldPicks((p) => ({ ...p, [g.key]: {} })); // reset per-field overrides to the new primary
  };
  const pickField = (g: DuplicateGroup, fk: string, cid: string) => setFieldPicks((p) => ({ ...p, [g.key]: { ...(p[g.key] || {}), [fk]: cid } }));
  const isExcluded = (g: DuplicateGroup, fk: string, val: string) => !!excluded[g.key]?.has(fk + '::' + val);
  const toggleTag = (g: DuplicateGroup, fk: string, val: string) => setExcluded((p) => { const s = new Set(p[g.key] || []); const k = fk + '::' + val; if (s.has(k)) s.delete(k); else s.add(k); return { ...p, [g.key]: s }; });
  const openRecord = (c: DedupContact) => { if (!String(c.id).startsWith('demo-')) window.open('/contacts/' + c.id, '_blank', 'noopener'); };

  // Which record's value wins for a pick-field: NONE (deselected) → empty; an
  // explicit override; else the primary (if it has a value); else the first record that does.
  const winnerId = (g: DuplicateGroup, f: FieldDef): string => {
    const override = fieldPicks[g.key]?.[f.key];
    if (override === NONE) return '';
    if (override) return override;
    const pid = primaryOf(g);
    const primary = g.contacts.find((c) => c.id === pid);
    if (primary && f.get(primary)) return pid;
    const withVal = g.contacts.find((c) => f.get(c));
    return withVal ? withVal.id : pid;
  };

  const doMerge = async (g: DuplicateGroup) => {
    const sid = primaryOf(g);
    const mergeIds = g.contacts.map((c) => c.id).filter((id) => id !== sid);
    if (!mergeIds.length) return;
    // Resolved field values to set on the survivor (sent to the backend merge).
    const fields: Record<string, unknown> = {};
    for (const f of FIELDS) {
      if (f.kind === 'union') {
        const u = Array.from(new Set(g.contacts.flatMap((c) => f.getArr!(c)))).filter((v) => !isExcluded(g, f.key, v));
        if (u.length) fields[f.key] = u;
      } else if (f.kind === 'pickset') {
        const win = g.contacts.find((c) => c.id === winnerId(g, f));
        fields[f.key] = win ? f.getArr!(win) : []; // chosen record's whole set (or [] when dropped)
      } else {
        // Send the resolved value, incl. '' when the agent deselected the field
        // (a drop clears the survivor's value). Name can't be dropped (identity).
        const win = g.contacts.find((c) => c.id === winnerId(g, f));
        fields[f.key] = win ? f.get(win) : '';
      }
    }
    if (!MERGE_ENABLED) {
      setNotice('Merge runs once the backend endpoint (POST /contacts/:id/merge) is live — detection and the field-level review are ready now.');
      setTimeout(() => setNotice(''), 4500);
      return;
    }
    setBusy(g.key);
    try {
      await vApi.mergeContacts(sid, mergeIds, fields);
      setDismissed((p) => new Set(p).add(g.key)); // hide locally (NOT a "not duplicates" decision)
      refetch();
    } finally { setBusy(null); }
  };

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const SUB = '#94a3b8';

  return (
    <div style={{ fontFamily: "'Open Sans',sans-serif", paddingBottom: 40 }}>
      <div className="ptb">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Ic name="Copy" size={16} style={{ color: 'rgba(255,255,255,.7)' }} />
          <h1>Duplicates</h1>
        </div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', letterSpacing: '.4px' }}>{today}</div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 24px', background: '#fff', borderBottom: '1px solid #e2e8f0' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>
          {isLoading ? 'Scanning contacts…' : groups.length ? `${groups.length} potential duplicate group${groups.length !== 1 ? 's' : ''}` : 'No duplicates found'}
        </span>
        <button onClick={() => refetch()} disabled={isFetching} title="Re-scan contacts" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', borderRadius: 6, border: '1px solid #d9dde5', background: '#f9fafb', color: '#64748b', fontSize: 12, fontWeight: 600, cursor: isFetching ? 'default' : 'pointer', opacity: isFetching ? .6 : 1 }}>
          <Ic name="Sync" size={13} /> Re-scan
        </button>
      </div>

      {demo && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 24px', background: 'var(--amber-50)', borderBottom: '1px solid rgba(var(--amber-700-rgb),.25)', fontSize: 12.5, color: 'var(--amber-800)' }}>
          <Ic name="Copy" size={13} /> Showing sample duplicates — not your real contacts.
          <button onClick={() => router.push('/contacts/duplicates')} style={{ marginLeft: 'auto', height: 26, padding: '0 10px', borderRadius: 5, border: '1px solid rgba(var(--amber-700-rgb),.4)', background: 'transparent', color: 'var(--amber-800)', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', fontFamily: "'Open Sans',sans-serif" }}>Exit sample</button>
        </div>
      )}

      {notice && (
        <div style={{ margin: '14px 24px 0', padding: '10px 14px', background: 'var(--amber-50)', border: '1px solid rgba(var(--amber-700-rgb),.35)', borderRadius: 8, color: 'var(--amber-800)', fontSize: 12.5 }}>{notice}</div>
      )}

      <div style={{ padding: '20px 24px', maxWidth: 980, margin: '0 auto' }}>
        {isLoading ? (
          <div style={{ textAlign: 'center', color: SUB, padding: '48px 0', fontSize: 13 }}>Scanning your contacts for duplicates…</div>
        ) : !groups.length ? (
          <div style={{ textAlign: 'center', padding: '48px 0' }}>
            <div style={{ display: 'inline-flex', marginBottom: 12, color: 'var(--success)' }}><Ic name="Check" size={34} /></div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#334155' }}>No duplicates found</div>
            <div style={{ fontSize: 13, color: SUB, marginTop: 6 }}>Your contacts look unique by email, phone, and name &amp; company.</div>
            {!demo && (
              <button onClick={() => router.push('/contacts/duplicates?demo=1')} style={{ marginTop: 18, height: 32, padding: '0 16px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif" }}>Preview with sample data</button>
            )}
          </div>
        ) : groups.map((g) => {
          const pid = primaryOf(g);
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
          const footerBtn: React.CSSProperties = { height: 32, width: 104, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 700, letterSpacing: '.5px', textTransform: 'uppercase', color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' };
          const hoverPrimary = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; };
          const hoverReset = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; };
          return (
            <div key={g.key} style={{ border: '1px solid #e2e8f0', borderRadius: 12, marginBottom: 18, overflow: 'hidden', background: '#fff' }}>
              {/* Comparison grid — no header bar; confidence + matched-field cues live in the first column */}
              <div style={{ display: 'grid', gridTemplateColumns: gridCols, fontSize: 12.5, color: '#334155' }}>
                {/* Header row — corner = Likely/Possible chip; each column = Keep / Will-be-removed toggle + open icon */}
                <div style={{ borderBottom: SEP, padding: '12px', display: 'flex', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: g.confidence === 'high' ? 'var(--primary)' : 'var(--amber-800)' }}>{g.confidence === 'high' ? 'Duplicate' : 'Possible duplicate'}</span>
                </div>
                {cols.map((c) => {
                  const keep = c.id === pid;
                  return (
                    <label key={c.id} style={{ borderBottom: SEP, borderLeft: SEP, padding: '12px', cursor: 'pointer', background: keep ? 'rgba(var(--primary-rgb),.05)' : '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input type="radio" name={`pri-${g.key}`} checked={keep} onChange={() => setPrimary(g, c.id)} style={{ position: 'absolute', opacity: 0, width: 0, height: 0 }} />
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
                                const ex = isExcluded(g, f.key, t);
                                return (
                                  <span key={t} onClick={() => toggleTag(g, f.key, t)} title={ex ? 'Excluded — click to keep' : 'Kept — click to exclude'} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' }}>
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
                  const win = winnerId(g, f);
                  const dropped = !win; // every value deselected → field is empty after merge
                  return (
                    <div key={f.key} style={{ display: 'contents' }}>
                      {labelCell}
                      {cols.map((c) => {
                        const v = f.get(c);
                        const isWin = c.id === win && !!v;
                        const clickable = !!v; // click to select as winner, or click the selected one again to drop the field
                        const onPick = () => { if (!isWin) pickField(g, f.key, c.id); else if (f.key !== 'name') pickField(g, f.key, NONE); };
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

              {/* Footer — standard modal footer: centered, equal-width, neutral rest → fill on hover */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '0 20px', height: 60, borderTop: SEP, background: '#eef1f6' }}>
                <button title="These aren't duplicates — keep both contacts" onClick={() => dismiss(g.key)} disabled={!!busy} style={footerBtn} onMouseEnter={hoverPrimary} onMouseLeave={hoverReset}>Keep</button>
                <button onClick={() => doMerge(g)} disabled={busy === g.key} style={{ ...footerBtn, cursor: busy === g.key ? 'default' : 'pointer', opacity: busy === g.key ? .6 : 1 }} onMouseEnter={(e) => { if (busy !== g.key) hoverPrimary(e); }} onMouseLeave={hoverReset}>{busy === g.key ? 'Merging…' : 'Merge'}</button>
              </div>
            </div>
          );
        })}

        {!isLoading && !!groups.length && (
          <div style={{ textAlign: 'center', marginTop: 8 }}>
            <button onClick={() => router.push('/contacts')} style={{ height: 32, padding: '0 18px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif" }}>Back to Contacts</button>
          </div>
        )}
      </div>
    </div>
  );
}
