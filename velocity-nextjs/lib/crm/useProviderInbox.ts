"use client";
// useProviderInbox — live unread provider mail for the inbox surfaces.
//
// Port of the app.jsx orchestration from the original (crm/js/app.jsx
// lines 905-991, minus toasts/vRealtime which aren't ported yet):
//   • Poll emailProvider.fetchRecentInbox(20) every 5 minutes — the same
//     cadence as the original ("conservative for Gmail's rate limits").
//   • Pause while the tab is hidden; catch up immediately on return.
//   • Keep only mail from senders who are CRM contacts (top-level email
//     or any sub-person email).
//   • Drop msgIds the agent already dismissed (same localStorage key the
//     original and InboxSection use, so dismissals are shared).
//
// dismiss(item) marks the provider message read (best-effort), persists
// the msgId to the dismissed-set, and removes it from the local list.

import { useCallback, useEffect, useRef, useState } from 'react';
import { getEmailProvider, providerConnected, type ProviderInboxItem } from '@/lib/crm/providerClient';

const DISMISSED_KEY = 'velocity:gmail-inbox-dismissed';
const POLL_MS = 5 * 60 * 1000;

interface ContactEmailish {
  email?: string | null;
  people?: Array<{ email?: string | null }> | null;
}

export function readDismissed(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]') as string[]); }
  catch { return new Set(); }
}

export function persistDismissedMsgId(msgId: string): void {
  try {
    const arr = JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]') as string[];
    if (!arr.includes(msgId)) {
      arr.push(msgId);
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(arr));
    }
  } catch { /* noop */ }
}

export function useProviderInbox(contacts: ContactEmailish[] | undefined): {
  liveInbox: ProviderInboxItem[];
  dismissInboxItem: (item: { id: string; msgId?: string; source?: string }) => void;
} {
  const [raw, setRaw] = useState<ProviderInboxItem[]>([]);
  const [items, setItems] = useState<ProviderInboxItem[]>([]);
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;

  // Poll loop — keyed on nothing: it self-checks the provider each tick
  // so connecting mid-session starts feeding without a remount.
  useEffect(() => {
    let cancelled = false;
    const doPull = async () => {
      if (document.hidden) return;
      if (!providerConnected()) return;
      try {
        const got = await getEmailProvider()?.fetchRecentInbox?.(20);
        if (!cancelled && Array.isArray(got)) setRaw(got);
      } catch { /* token expired mid-session etc. — retry next tick */ }
    };
    doPull();
    const id = setInterval(doPull, POLL_MS);
    const onVis = () => { if (!document.hidden) doPull(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelled = true; clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  // Filter raw pulls against CRM contacts + the dismissed set.
  useEffect(() => {
    if (!raw.length) { setItems([]); return; }
    const dismissed = readDismissed();
    const crmEmails = new Set<string>();
    (contactsRef.current || []).forEach((c) => {
      if (c.email) crmEmails.add(c.email.toLowerCase());
      (c.people || []).forEach((p) => { if (p.email) crmEmails.add(p.email.toLowerCase()); });
    });
    setItems(raw.filter((i) => {
      const em = (i.contactEmail || '').toLowerCase();
      return !!em && crmEmails.has(em) && !dismissed.has(i.msgId);
    }));
  }, [raw, contacts]);

  const dismissInboxItem = useCallback((item: { id: string; msgId?: string; source?: string }) => {
    if (item.msgId) {
      persistDismissedMsgId(item.msgId);
      // Mark read at the provider so the unread state clears in Gmail too.
      try { void getEmailProvider()?.markRead?.(item.msgId); } catch { /* best-effort */ }
    }
    setItems((prev) => prev.filter((i) => i.id !== item.id));
  }, []);

  return { liveInbox: items, dismissInboxItem };
}
