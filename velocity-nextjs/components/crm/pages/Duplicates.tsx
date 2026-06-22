"use client";
// Duplicates — a full-page workspace for finding and merging duplicate contacts
// (route /contacts/duplicates, reached from the Contacts menu under Recycle Bin).
//
// Best-in-class pattern (Google "Merge & fix" / HubSpot "Manage duplicates"):
// a review queue of duplicate GROUPS. Each card shows the candidates side by
// side, the agent picks which record SURVIVES, and merges (the rest fold in and
// are soft-deleted → recoverable in the Recycle Bin) or marks "Not duplicates".
//
// Detection is client-side + pure (lib/crm/dedup). The merge itself is delegated
// to the backend (POST /contacts/:id/merge — docs/features/contact-dedup.md);
// until that endpoint lands, Merge shows a "pending backend" notice and the
// review/detection is fully usable.
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { vApi } from '@/lib/crm/client';
import { findDuplicateGroups, suggestSurvivor, reasonLabel, type DedupContact, type DuplicateGroup } from '@/lib/crm/dedup';
import { Ic } from '@/components/crm/Ic';

const MERGE_ENABLED = false; // flips true once POST /contacts/:id/merge is live

export default function Duplicates() {
  const router = useRouter();
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['contacts', 'list', 'dedup'],
    queryFn: async () => {
      const r = await vApi.getContacts({ from: 0, to: 1000 });
      return ((r as { items?: DedupContact[] }).items ?? []) as DedupContact[];
    },
    staleTime: 30_000,
  });
  const contacts = useMemo(() => data ?? [], [data]);
  const allGroups = useMemo(() => findDuplicateGroups(contacts), [contacts]);

  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [survivors, setSurvivors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>('');
  const groups = allGroups.filter((g) => !dismissed.has(g.key));

  const survivorOf = (g: DuplicateGroup) => survivors[g.key] ?? suggestSurvivor(g).id;
  const dismiss = (key: string) => setDismissed((p) => new Set(p).add(key));

  const doMerge = async (g: DuplicateGroup) => {
    const sid = survivorOf(g);
    const mergeIds = g.contacts.map((c) => c.id).filter((id) => id !== sid);
    if (!mergeIds.length) return;
    if (!MERGE_ENABLED) {
      setNotice('Merge runs once the backend endpoint (POST /contacts/:id/merge) is live — detection and review are ready now.');
      setTimeout(() => setNotice(''), 4000);
      return;
    }
    setBusy(g.key);
    try {
      await (vApi as unknown as { mergeContacts: (id: string, ids: string[]) => Promise<unknown> }).mergeContacts(sid, mergeIds);
      dismiss(g.key);
      refetch();
    } finally { setBusy(null); }
  };

  const TXT = '#1e293b', SUB = '#94a3b8';
  const line = (c: DedupContact) => [c.email, c.phone1].filter(Boolean).join('  ·  ') || (c.company ? String(c.company) : '—');

  return (
    <div style={{ fontFamily: "'Open Sans',sans-serif", paddingBottom: 40 }}>
      {/* Page header */}
      <div style={{ background: '#2a3444', padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <Ic name="Copy" size={18} style={{ color: '#fff' }} />
        <span style={{ fontSize: 15, fontWeight: 700, color: '#fff', letterSpacing: '.3px' }}>Duplicates</span>
        <span style={{ fontSize: 13, color: 'rgba(255,255,255,.65)' }}>
          {isLoading ? 'Scanning…' : groups.length ? `${groups.length} potential duplicate group${groups.length !== 1 ? 's' : ''}` : 'None found'}
        </span>
        <button onClick={() => refetch()} disabled={isFetching} title="Re-scan" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', borderRadius: 6, border: '1px solid rgba(255,255,255,.2)', background: 'transparent', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: isFetching ? .6 : 1 }}>
          <Ic name="Sync" size={13} /> Re-scan
        </button>
      </div>

      {notice && (
        <div style={{ margin: '14px 24px 0', padding: '10px 14px', background: 'var(--amber-50)', border: '1px solid rgba(var(--amber-700-rgb),.35)', borderRadius: 8, color: 'var(--amber-800)', fontSize: 12.5 }}>{notice}</div>
      )}

      <div style={{ padding: '20px 24px', maxWidth: 920, margin: '0 auto' }}>
        {isLoading ? (
          <div style={{ textAlign: 'center', color: SUB, padding: '48px 0', fontSize: 13 }}>Scanning your contacts for duplicates…</div>
        ) : !groups.length ? (
          <div style={{ textAlign: 'center', padding: '48px 0' }}>
            <div style={{ display: 'inline-flex', marginBottom: 12, color: 'var(--success)' }}><Ic name="Check" size={34} /></div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#334155' }}>No duplicates found</div>
            <div style={{ fontSize: 13, color: SUB, marginTop: 6 }}>Your contacts look unique by email, phone, and name &amp; company.</div>
          </div>
        ) : groups.map((g) => {
          const sid = survivorOf(g);
          return (
            <div key={g.key} style={{ border: '1px solid #e2e8f0', borderRadius: 12, marginBottom: 16, overflow: 'hidden', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: '1px solid #eef1f6', background: '#f8fafc' }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: g.confidence === 'high' ? 'var(--amber-800)' : '#64748b', background: g.confidence === 'high' ? 'var(--amber-50)' : '#f1f5f9', border: `1px solid ${g.confidence === 'high' ? 'rgba(var(--amber-700-rgb),.35)' : '#e2e8f0'}`, borderRadius: 5, padding: '3px 9px' }}>{g.confidence === 'high' ? 'Likely duplicate' : 'Possible duplicate'}</span>
                <span style={{ fontSize: 12.5, color: '#64748b' }}>{g.reasons.map(reasonLabel).join(' · ')}</span>
                <span style={{ marginLeft: 'auto', fontSize: 12, color: SUB }}>{g.contacts.length} contacts · pick the one to keep</span>
              </div>

              {/* Side-by-side candidate cards */}
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(g.contacts.length, 3)}, 1fr)`, gap: 12, padding: 16 }}>
                {g.contacts.map((c) => {
                  const keep = c.id === sid;
                  return (
                    <label key={c.id} style={{ display: 'block', border: `1.5px solid ${keep ? 'var(--primary)' : '#e2e8f0'}`, borderRadius: 10, padding: '12px 14px', cursor: 'pointer', background: keep ? 'rgba(var(--primary-rgb),.04)' : '#fff', position: 'relative' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <input type="radio" name={`surv-${g.key}`} checked={keep} onChange={() => setSurvivors((p) => ({ ...p, [g.key]: c.id }))} style={{ accentColor: 'var(--primary)', cursor: 'pointer' }} />
                        <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: keep ? 'var(--primary)' : '#cbd5e1' }}>{keep ? 'Keep' : 'Merge in'}</span>
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: TXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name || '(no name)'}</div>
                      {([['Email', c.email], ['Phone', c.phone1], ['Company', c.company], ['Title', (c as Record<string, unknown>).title]] as Array<[string, unknown]>).map(([lbl, val]) => val ? (
                        <div key={lbl} style={{ fontSize: 12, color: '#475569', marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <span style={{ color: SUB }}>{lbl}: </span>{String(val)}
                        </div>
                      ) : null)}
                    </label>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderTop: '1px solid #eef1f6', background: '#fcfcfd' }}>
                <span style={{ fontSize: 12, color: SUB }}>{line(g.contacts.find((c) => c.id === sid) || g.contacts[0])}</span>
                <button onClick={() => dismiss(g.key)} disabled={!!busy} style={{ marginLeft: 'auto', height: 32, padding: '0 14px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif" }}>Not duplicates</button>
                <button onClick={() => doMerge(g)} disabled={busy === g.key} style={{ height: 32, padding: '0 16px', borderRadius: 6, border: '1px solid var(--primary)', background: 'var(--primary)', fontSize: 12, fontWeight: 600, color: '#fff', cursor: busy === g.key ? 'default' : 'pointer', opacity: busy === g.key ? .6 : 1, fontFamily: "'Open Sans',sans-serif" }}>{busy === g.key ? 'Merging…' : `Merge ${g.contacts.length - 1} into kept`}</button>
              </div>
            </div>
          );
        })}

        {!isLoading && (
          <div style={{ textAlign: 'center', marginTop: 8 }}>
            <button onClick={() => router.push('/contacts')} style={{ height: 32, padding: '0 18px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif" }}>Back to Contacts</button>
          </div>
        )}
      </div>
    </div>
  );
}
