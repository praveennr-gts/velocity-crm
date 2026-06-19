"use client";
// Inbox — Contacts › Inbox. Thin data wrapper around the verbatim port
// of crm/js/inbox-page.jsx (src/legacy/inbox-page.tsx).
//
// In the original, app.jsx mounted <InboxPage> with contacts / activities
// / inbox + callbacks (see crm/js/app.jsx:1655). We reproduce that here:
// load the same data the Dashboard does (with the identical seed
// fallback so the dev preview always has messages), and supply the
// navigation + log callbacks. The legacy component owns all of its own
// UI state (read/unread, deleted, selection, filters, sort, pagination)
// in localStorage + React state — this wrapper only feeds it data.

import { useEffect, useState } from 'react';
import { useRouter } from "next/navigation";
import { useQuery } from '@tanstack/react-query';
import { vApi } from '@/lib/crm/client';
import { SEED_CONTACTS, SEED_ACTIVITIES, SEED_INBOX, isDemoMode, mergeActivityMaps } from '@/lib/crm/seedData';
import { useProviderInbox } from '@/lib/crm/useProviderInbox';
import { useProvider } from '@/store/provider';
import { InboxPage } from '@/components/crm/legacy/inbox-page';
import type { Contact, ActivityRow, InboxItem } from '@/components/crm/legacy/inbox-page';
import EmailOutbox from '@/components/crm/EmailOutbox';

interface InboxData {
  contacts: Contact[];
  activities: Record<string, ActivityRow[]>;
  inbox: InboxItem[];
}

const SEED: InboxData = {
  contacts: SEED_CONTACTS as unknown as Contact[],
  activities: SEED_ACTIVITIES as unknown as Record<string, ActivityRow[]>,
  inbox: SEED_INBOX as unknown as InboxItem[],
};

function useInboxData() {
  const demo = isDemoMode();
  return useQuery<InboxData>({
    queryKey: ['inbox', 'data', demo],
    queryFn: async (): Promise<InboxData> => {
      // Fetch the live backend first (empty on failure).
      let real: InboxData;
      try {
        const [contactsRes, activitiesRes] = await Promise.all([
          vApi.getContacts({ from: 0, to: 200 }),
          vApi.getActivities({ limit: 500 }),
        ]);
        const contacts = ((contactsRes as { items?: unknown[] }).items ?? []) as Contact[];
        // Backend returns a flat activity list; the legacy InboxPage wants
        // them grouped by contact id (activities[cid] -> rows), the same
        // shape app.jsx held in memory.
        const flat = ((activitiesRes as { data?: unknown[] }).data ?? []) as ActivityRow[];
        const activities: Record<string, ActivityRow[]> = {};
        for (const a of flat) {
          const cid = (a as { cid?: string; contactId?: string }).cid
                   || (a as { cid?: string; contactId?: string }).contactId;
          if (!cid) continue;
          (activities[cid] ||= []).push(a);
        }
        real = { contacts, activities, inbox: [] };
      } catch {
        real = { contacts: [], activities: {}, inbox: [] };
      }
      // Demo mode (?demo=1, sticky): MERGE the seed demo dataset on top of
      // the live data so the page shows demo AND real messages together.
      // Demo Text/Email rows live in SEED_ACTIVITIES (correct channel
      // icons); the matching SEED_INBOX gmail rows dedup out by msgId.
      if (demo) {
        return {
          contacts: [...SEED.contacts, ...real.contacts],
          activities: mergeActivityMaps(
            SEED_ACTIVITIES as unknown as Record<string, ActivityRow[]>,
            real.activities,
          ),
          inbox: [...SEED.inbox, ...real.inbox],
        };
      }
      // Not in demo and backend empty → seed fallback so the page isn't blank.
      if (real.contacts.length === 0) return SEED;
      return real;
    },
  });
}

export default function Inbox() {
  const router = useRouter();
  const { emailUser } = useProvider();
  const { data } = useInboxData();
  const contacts = data?.contacts ?? [];
  const activities = data?.activities ?? {};
  // inbox[] is local state so the legacy setInbox prop has somewhere to
  // write; seeded once the query resolves.
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  useEffect(() => {
    if (data && data.inbox.length > 0 && inbox.length === 0) setInbox(data.inbox);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Live provider mail (Gmail unread, polled) merged on top — same
  // replace-gmail-rows semantics as the original app.jsx (lines 950-959):
  // re-apply the latest filtered pull each cycle, leave seed/lead rows be.
  const { liveInbox } = useProviderInbox(contacts);
  useEffect(() => {
    if (!liveInbox.length) return;
    setInbox((prev) => {
      const next = prev.filter((p) => (p as { source?: string }).source !== 'gmail');
      const existingIds = new Set(next.map((p) => p.id));
      const added = liveInbox.filter((f) => !existingIds.has(f.id)) as unknown as InboxItem[];
      if (!added.length && next.length === prev.length) return prev;
      return [...added, ...next];
    });
  }, [liveInbox]);

  return (
    <>
      {/* Server-side outbox for in-flight / failed SendGrid mail. Renders null
          when nothing is queued, so it's invisible until there's mail to show. */}
      <EmailOutbox />
      <InboxPage
      contacts={contacts}
      activities={activities}
      inbox={inbox}
      setInbox={setInbox}
      setActivities={() => {}}
      onViewContact={(c) => router.push('/contacts/' + c.id)}
      onLogActivity={async (rec) => {
        // Persist a logged reply/call best-effort; the modal closes either
        // way. Optimistic in-list updates aren't needed — replies are
        // outbound and don't appear in the inbound inbox list.
        try { await vApi.createActivity(rec as never); } catch { /* best-effort */ }
      }}
      emailUser={emailUser}
      />
    </>
  );
}
