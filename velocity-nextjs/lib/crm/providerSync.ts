"use client";
// providerSync — runs ALL provider syncs together on connect/restore and emits
// each one's lifecycle to the shared status pill (SyncStatusToast), so the pill
// can show "Syncing Contacts, Calendar & Email…" → a combined result (Outlook-
// style). Each runner is independent and best-effort:
//   • contacts — Gmail-only two-way reconcile (runContactSync no-ops elsewhere)
//   • calendar — provider events → CRM activities (any provider with calendar)
//   • email    — pull recent unread inbox (any provider with a mailbox)
// A runner that can't run on the connected provider stays silent (no pill line)
// rather than flashing "Syncing…" then nothing.
import { emitSync, fetchAllCrmContacts, runContactSync } from '@/lib/crm/contactSync';
import { pullProviderCalendar } from '@/lib/crm/calendarSync';
import { getEmailProvider } from '@/lib/crm/providerClient';

// window.emailProvider is injected by an afterInteractive <Script>, so on a
// fresh load it may not exist yet when the on-connect sync fires. Poll for it
// (same approach as contactSync.waitForProvider) so calendar/email don't no-op
// on refresh.
async function waitForEmailProvider(timeoutMs = 6000): Promise<ReturnType<typeof getEmailProvider>> {
  const start = Date.now();
  for (;;) {
    const ep = getEmailProvider();
    if (ep) return ep;
    if (Date.now() - start > timeoutMs) return undefined;
    await new Promise((r) => setTimeout(r, 150));
  }
}

export interface CalendarSyncResult { imported: number; updated: number }

// Pull provider calendar events into CRM activities. Matches against the real
// CRM contacts (so events link to the right person), persists via vApi.
export async function runCalendarSync(): Promise<CalendarSyncResult | null> {
  const ep = await waitForEmailProvider();
  if (!ep || !(ep as { pullCalendarEvents?: unknown }).pullCalendarEvents) return null;
  emitSync({ phase: 'start', source: 'calendar' });
  try {
    const contacts = await fetchAllCrmContacts();
    const res = await pullProviderCalendar(contacts);
    const imported = res.imported || 0;
    const updated = res.updated || 0;
    emitSync({ phase: 'done', source: 'calendar', imported, updated });
    return { imported, updated };
  } catch (e) {
    console.error('[providerSync] calendar pull failed', e);
    emitSync({ phase: 'error', source: 'calendar' });
    return null;
  }
}

export interface EmailSyncResult { newCount: number }

// Pull recent unread inbox so it's warm everywhere (Dashboard/Inbox) and the
// pill can report new mail. Read-only — email isn't persisted as CRM records.
export async function runEmailSync(): Promise<EmailSyncResult | null> {
  const ep = await waitForEmailProvider();
  const fetchRecentInbox = (ep as { fetchRecentInbox?: (n: number) => Promise<unknown> })?.fetchRecentInbox;
  if (!fetchRecentInbox) return null;
  emitSync({ phase: 'start', source: 'email' });
  try {
    const got = await fetchRecentInbox(20);
    const newCount = Array.isArray(got) ? got.length : 0;
    emitSync({ phase: 'done', source: 'email', newCount });
    return { newCount };
  } catch (e) {
    console.error('[providerSync] inbox pull failed', e);
    emitSync({ phase: 'error', source: 'email' });
    return null;
  }
}

export interface AllProviderSyncResult {
  contacts: Awaited<ReturnType<typeof runContactSync>>;
  calendar: CalendarSyncResult | null;
  email: EmailSyncResult | null;
}

// Run all three concurrently. Each emits its own pill lifecycle; the pill
// aggregates them. One failing never blocks the others.
export async function runAllProviderSync(opts: { providerKey: string }): Promise<AllProviderSyncResult> {
  const [contacts, calendar, email] = await Promise.all([
    runContactSync(opts).catch((e) => { console.error('[providerSync] contact sync failed', e); return null; }),
    runCalendarSync(),
    runEmailSync(),
  ]);
  return { contacts, calendar, email };
}
