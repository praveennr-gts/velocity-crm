"use client";
// Duplicates — full-page workspace for finding and merging duplicate contacts
// (route /contacts/duplicates, from the Contacts menu under Recycle Bin).
//
// Best-in-class merge UX (Salesforce / Zoho model): for each duplicate GROUP, a
// field-by-field comparison — fields as rows, the duplicate records as columns.
// You pick which record is KEPT (primary) and, for any field where the records
// differ, click the value that should win. Non-conflicting values auto-carry;
// tags/types are unioned. The result is the merged record.
//
// Scope: INDIVIDUAL contacts. Contact groups (multi-person households) are
// excluded from this pass — merging households needs distinct semantics.
//
// Detection is client-side + pure (lib/crm/dedup). The merge itself is delegated
// to the backend (POST /contacts/:id/merge, with the resolved field values —
// docs/features/contact-dedup.md); until that lands, Merge shows a notice and
// the detection/review is fully usable. View sample data via the empty-state
// button (or ?demo=1).
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { vApi } from '@/lib/crm/client';
import { findDuplicateGroups, suggestSurvivor, reasonLabel, type DedupContact, type DuplicateGroup } from '@/lib/crm/dedup';
import { getDedupDismissed, addDedupDismissed } from '@/lib/crm/dedupDismissed';
import { Ic } from '@/components/crm/Ic';

const MERGE_ENABLED = false; // flips true once POST /contacts/:id/merge is live

const DEMO: DedupContact[] = [
  // Group 1 — same email (high confidence); every field differs so the picker shows.
  { id: 'demo-1', name: 'Jonathan Carter', email: 'jcarter@gmail.com', phone1: '(415) 555-0101', phone2: '(415) 555-7777', company: 'Carter Realty', title: 'Owner', address: '12 Oak St', city: 'San Francisco', state: 'CA', zip: '94110', birthday: '1980-05-14', status: 'Warm', source: 'Zillow', types: ['Buyer'], tags: ['VIP'] },
  { id: 'demo-2', name: 'Jon Carter', email: 'jcarter@gmail.com', phone1: '415-555-9988', phone2: '', company: 'Carter Realty Group', title: 'Principal', address: '12 Oak Street', city: 'San Francisco', state: 'CA', zip: '94110', birthday: '', status: 'Hot', source: 'Referral', types: ['Investor'], tags: ['Sphere'] },
  // Group 2 — same phone (high confidence); birthday matches (no pick), phone2 only on one (auto-fills).
  { id: 'demo-3', name: 'Maria Lopez', email: 'maria.lopez@example.com', phone1: '(212) 555-0144', phone2: '', company: 'Lopez & Co', title: 'Agent', address: '88 5th Ave', city: 'New York', state: 'NY', zip: '10011', birthday: '1990-09-02', status: 'Hot', source: 'Open House', types: ['Seller'], tags: ['Renter'] },
  { id: 'demo-4', name: 'Maria Lopez', email: 'mlopez@lopezgroup.com', phone1: '+1 212 555 0144', phone2: '(212) 555-2222', company: 'Lopez Group', title: 'Broker', address: '88 Fifth Avenue', city: 'New York', state: 'NY', zip: '10011', birthday: '1990-09-02', status: 'Warm', source: 'Website', types: ['Seller', 'Landlord'], tags: ['VIP'] },
];

const str = (v: unknown): string => (v || v === 0 ? String(v) : '');
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

type FieldDef = { key: string; label: string; kind: 'pick' | 'union'; get: (c: DedupContact) => string; getArr?: (c: DedupContact) => string[] };
const addressOf = (c: DedupContact) => ['address', 'city', 'state', 'zip'].map((k) => str((c as Record<string, unknown>)[k])).filter(Boolean).join(', ');
const FIELDS: FieldDef[] = [
  { key: 'email', label: 'Email', kind: 'pick', get: (c) => str(c.email) },
  { key: 'phone1', label: 'Phone', kind: 'pick', get: (c) => str(c.phone1) },
  { key: 'phone2', label: 'Alt phone', kind: 'pick', get: (c) => str(c.phone2) },
  { key: 'company', label: 'Company', kind: 'pick', get: (c) => str(c.company) },
  { key: 'title', label: 'Title', kind: 'pick', get: (c) => str((c as Record<string, unknown>).title) },
  { key: 'address', label: 'Address', kind: 'pick', get: (c) => addressOf(c) },
  { key: 'birthday', label: 'Birthday', kind: 'pick', get: (c) => str((c as Record<string, unknown>).birthday) },
  { key: 'status', label: 'Status', kind: 'pick', get: (c) => str((c as Record<string, unknown>).status) },
  { key: 'source', label: 'Source', kind: 'pick', get: (c) => str((c as Record<string, unknown>).source) },
  { key: 'types', label: 'Type', kind: 'union', get: () => '', getArr: (c) => arr((c as Record<string, unknown>).types) },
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

  // Which record's value wins for a pick-field: an explicit override, else the
  // primary (if it has a value), else the first record that has one.
  const winnerId = (g: DuplicateGroup, f: FieldDef): string => {
    const override = fieldPicks[g.key]?.[f.key];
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
        const u = Array.from(new Set(g.contacts.flatMap((c) => f.getArr!(c))));
        if (u.length) fields[f.key] = u;
      } else {
        const win = g.contacts.find((c) => c.id === winnerId(g, f));
        const v = win ? f.get(win) : '';
        if (v) fields[f.key] = v;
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
          const gridCols = `132px repeat(${cols.length}, minmax(0, 1fr))`;
          return (
            <div key={g.key} style={{ border: '1px solid #e2e8f0', borderRadius: 12, marginBottom: 18, overflow: 'hidden', background: '#fff' }}>
              {/* Group header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: '1px solid #eef1f6', background: '#f8fafc' }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: g.confidence === 'high' ? 'var(--amber-800)' : '#64748b', background: g.confidence === 'high' ? 'var(--amber-50)' : '#f1f5f9', border: `1px solid ${g.confidence === 'high' ? 'rgba(var(--amber-700-rgb),.35)' : '#e2e8f0'}`, borderRadius: 5, padding: '3px 9px' }}>{g.confidence === 'high' ? 'Likely duplicate' : 'Possible duplicate'}</span>
                <span style={{ fontSize: 12.5, color: '#64748b' }}>{g.reasons.map(reasonLabel).join(' · ')}</span>
                <span style={{ marginLeft: 'auto', fontSize: 12, color: SUB }}>Choose the record to keep, then pick the winning value for any field that differs</span>
              </div>

              {/* Comparison grid */}
              <div style={{ display: 'grid', gridTemplateColumns: gridCols, fontSize: 12.5, color: '#334155' }}>
                {/* Column headers — pick the primary */}
                <div style={{ borderBottom: '1px solid #eef1f6' }} />
                {cols.map((c) => {
                  const keep = c.id === pid;
                  return (
                    <label key={c.id} style={{ borderBottom: '1px solid #eef1f6', borderLeft: '1px solid #f1f5f9', padding: '10px 12px', cursor: 'pointer', background: keep ? 'rgba(var(--primary-rgb),.05)' : '#fff' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input type="radio" name={`pri-${g.key}`} checked={keep} onChange={() => setPrimary(g, c.id)} style={{ accentColor: 'var(--primary)', cursor: 'pointer' }} />
                        <span style={{ fontSize: 13.5, fontWeight: 600, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name || '(no name)'}</span>
                      </div>
                      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', marginTop: 4, color: keep ? 'var(--primary)' : '#cbd5e1' }}>{keep ? 'Keep this record' : 'Will be removed'}</div>
                    </label>
                  );
                })}

                {/* Field rows */}
                {visibleFields.map((f) => {
                  const win = f.kind === 'pick' ? winnerId(g, f) : '';
                  const distinct = new Set(cols.map((c) => f.get(c)).filter(Boolean));
                  const hasChoice = f.kind === 'pick' && distinct.size > 1;
                  const union = f.kind === 'union' ? Array.from(new Set(cols.flatMap((c) => f.getArr!(c)))) : [];
                  return (
                    <div key={f.key} style={{ display: 'contents' }}>
                      <div style={{ padding: '9px 12px', borderBottom: '1px solid #f4f6f9', color: SUB, fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.3px' }}>{f.label}</div>
                      {f.kind === 'union' ? (
                        <div style={{ gridColumn: `2 / span ${cols.length}`, padding: '9px 12px', borderBottom: '1px solid #f4f6f9', borderLeft: '1px solid #f1f5f9', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {union.length ? union.map((t) => (
                            <span key={t} style={{ fontSize: 11.5, background: '#eef1f6', color: '#475569', borderRadius: 4, padding: '2px 8px' }}>{t}</span>
                          )) : <span style={{ color: '#cbd5e1' }}>—</span>}
                          <span style={{ marginLeft: 'auto', alignSelf: 'center', fontSize: 10.5, color: '#cbd5e1', textTransform: 'uppercase', letterSpacing: '.3px' }}>combined</span>
                        </div>
                      ) : cols.map((c) => {
                        const v = f.get(c);
                        const isWin = c.id === win && !!v;
                        const clickable = hasChoice && !!v;
                        return (
                          <div key={c.id}
                            onClick={clickable ? () => pickField(g, f.key, c.id) : undefined}
                            style={{ padding: '9px 12px', borderBottom: '1px solid #f4f6f9', borderLeft: isWin ? '2px solid var(--primary)' : '1px solid #f1f5f9', background: isWin ? 'rgba(var(--primary-rgb),.05)' : '#fff', cursor: clickable ? 'pointer' : 'default', display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            {isWin && <Ic name="Check" size={12} style={{ color: 'var(--primary)', flexShrink: 0 }} />}
                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: v ? '#334155' : '#cbd5e1' }}>{v || '—'}</span>
                            {clickable && !isWin && <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--primary)', opacity: .8, flexShrink: 0 }}>use</span>}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Footer actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderTop: '1px solid #eef1f6', background: '#fcfcfd' }}>
                <span style={{ fontSize: 12, color: SUB }}>Keeping <span style={{ color: '#334155', fontWeight: 600 }}>{(cols.find((c) => c.id === pid) || cols[0]).name || '(no name)'}</span>{cols.length > 1 ? `, merging ${cols.length - 1} in` : ''}</span>
                <button onClick={() => dismiss(g.key)} disabled={!!busy} style={{ marginLeft: 'auto', height: 32, padding: '0 14px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif" }}>Not duplicates</button>
                <button onClick={() => doMerge(g)} disabled={busy === g.key} style={{ height: 32, padding: '0 16px', borderRadius: 6, border: '1px solid var(--primary)', background: 'var(--primary)', fontSize: 12, fontWeight: 600, color: '#fff', cursor: busy === g.key ? 'default' : 'pointer', opacity: busy === g.key ? .6 : 1, fontFamily: "'Open Sans',sans-serif" }}>{busy === g.key ? 'Merging…' : 'Merge'}</button>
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
