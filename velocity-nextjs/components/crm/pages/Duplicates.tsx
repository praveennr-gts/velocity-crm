"use client";
// Duplicates — full-page workspace for finding and merging duplicate contacts
// (route /contacts/duplicates, from the Contacts menu under Recycle Bin).
//
// This page is the scan + list of duplicate GROUPS; the field-by-field merge
// review for each group lives in <DuplicateCompare/> (reused here inline and,
// later, inside a modal opened from the duplicates overview).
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
import { findDuplicateGroups, type DedupContact, type DuplicateGroup } from '@/lib/crm/dedup';
import { getDedupDismissed, addDedupDismissed } from '@/lib/crm/dedupDismissed';
import { Ic } from '@/components/crm/Ic';
import DuplicateCompare from '@/components/crm/DuplicateCompare';

const MERGE_ENABLED = false; // flips true once POST /contacts/:id/merge is live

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

const SUB = '#94a3b8';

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
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>('');
  const groups = allGroups.filter((g) => !dismissed.has(g.key));

  // Load persisted "Not duplicates" decisions after mount (avoids SSR/localStorage mismatch).
  useEffect(() => { setDismissed(getDedupDismissed()); }, []);

  // "Not duplicates" — persist the decision and hide the group.
  const dismiss = (g: DuplicateGroup) => { addDedupDismissed(g.key); setDismissed((p) => new Set(p).add(g.key)); };

  // Run the merge (resolved fields come from <DuplicateCompare/>).
  const handleMerge = async (g: DuplicateGroup, sid: string, mergeIds: string[], fields: Record<string, unknown>) => {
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

      <div style={{ padding: '20px 24px', maxWidth: 980, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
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
        ) : groups.map((g) => (
          <DuplicateCompare
            key={g.key}
            group={g}
            busy={busy === g.key}
            onMerge={(sid, mergeIds, fields) => handleMerge(g, sid, mergeIds, fields)}
            onDismiss={dismiss}
          />
        ))}

        {!isLoading && !!groups.length && (
          <div style={{ textAlign: 'center', marginTop: 8 }}>
            <button onClick={() => router.push('/contacts')} style={{ height: 32, padding: '0 18px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif" }}>Back to Contacts</button>
          </div>
        )}
      </div>
    </div>
  );
}
