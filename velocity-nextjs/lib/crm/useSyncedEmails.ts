"use client";
// useSyncedEmails — the contact's real correspondence, fetched from the
// connected provider for the Activity-tab timeline.
//
// Port of detail-page.jsx lines 570-596 (the doSync flow), preserving:
//   • Per-contact cache with a 30s TTL so tab flips don't refetch.
//   • Fetch across ALL the contact's emails (sub-people first, falling
//     back to the top-level email), deduped by provider msgId.
//   • Display name resolution: received mail shows the matching
//     sub-person's name (or the sender's), sent mail shows "Me".
//   • 5-minute auto-refresh while the Activity tab is open.
//
// These rows are display-only (never persisted) — the timeline merge in
// ContactDetail dedups them against persisted activities by externalId.

import { useCallback, useEffect, useRef, useState } from 'react';
import { getEmailProvider, providerConnected, type ProviderEmailItem } from '@/lib/crm/providerClient';

export interface SyncedEmailAct extends ProviderEmailItem {
  n: string;    // display name on the timeline row
  cid: string;  // owning contact
}

interface ContactEmailish {
  id: string;
  name?: string;
  email?: string | null;
  people?: Array<{ name?: string; email?: string | null }> | null;
}

const CACHE_TTL_MS = 30_000;
const REFRESH_MS = 5 * 60 * 1000;

export function useSyncedEmails(contact: ContactEmailish | null, active: boolean): {
  syncedEmails: SyncedEmailAct[];
  syncingEmails: boolean;
  refreshEmails: () => void;
} {
  const [syncedEmails, setSyncedEmails] = useState<SyncedEmailAct[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncKey, setSyncKey] = useState(0);
  const cacheRef = useRef<Record<string, { emails: SyncedEmailAct[]; lastSync: number }>>({});
  const contactRef = useRef(contact);
  contactRef.current = contact;
  const cid = contact?.id;

  const doSync = useCallback(async (force: boolean) => {
    const c = contactRef.current;
    if (!c || !providerConnected()) return;
    const cached = cacheRef.current[c.id];
    if (!force && cached && Date.now() - cached.lastSync < CACHE_TTL_MS) {
      setSyncedEmails(cached.emails);
      return;
    }
    setSyncing(true);
    try {
      const emails: SyncedEmailAct[] = [];
      const seen = new Set<string>();
      const peopleEmails = (c.people || []).map((p) => p.email).filter(Boolean) as string[];
      const addrs = peopleEmails.length ? peopleEmails : (c.email ? [c.email] : []);
      const emailToName: Record<string, string> = {};
      (c.people || []).forEach((p) => { if (p.email && p.name) emailToName[p.email.toLowerCase()] = p.name; });
      const ep = getEmailProvider();
      for (const em of addrs) {
        const result = await ep?.fetchEmails?.(em, 50);
        if (!result) continue;
        (result.received || []).forEach((e) => {
          if (seen.has(e.msgId)) return;
          seen.add(e.msgId);
          emails.push({ ...e, n: emailToName[(e.from || '').toLowerCase()] || e.fromName || c.name || '', cid: c.id });
        });
        (result.sent || []).forEach((e) => {
          if (seen.has(e.msgId)) return;
          seen.add(e.msgId);
          emails.push({ ...e, n: 'Me', cid: c.id });
        });
      }
      cacheRef.current[c.id] = { emails, lastSync: Date.now() };
      setSyncedEmails(emails);
    } catch (e) {
      console.error('Email sync error:', e);
    } finally {
      setSyncing(false);
    }
  }, []);

  // New contact → show cached immediately (or clear), then revalidate on
  // tab open below.
  useEffect(() => {
    setSyncedEmails(cid ? (cacheRef.current[cid]?.emails ?? []) : []);
  }, [cid]);

  // Sync when the Activity tab opens (cache-aware) and on manual refresh
  // (forced) — same trigger matrix as the original.
  useEffect(() => {
    if (!active || !cid) return;
    void doSync(syncKey > 0);
  }, [active, cid, syncKey, doSync]);

  // Auto-refresh every 5 minutes while the tab stays open.
  useEffect(() => {
    if (!active || !cid) return;
    const iv = setInterval(() => { void doSync(true); }, REFRESH_MS);
    return () => clearInterval(iv);
  }, [active, cid, doSync]);

  return {
    syncedEmails,
    syncingEmails: syncing,
    refreshEmails: () => setSyncKey((k) => k + 1),
  };
}
