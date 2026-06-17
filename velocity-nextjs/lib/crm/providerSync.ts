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
import { pullProviderCalendar, reconcileCalendarPush, flushPendingCalDeletes } from '@/lib/crm/calendarSync';
import { getEmailProvider } from '@/lib/crm/providerClient';
import { readDismissed } from '@/lib/crm/useProviderInbox';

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

// Coalesce overlapping runs (the background scheduler must never stack on the
// on-connect sync or a previous slow tick). A busy runner just no-ops.
let calInFlight = false;
let emailInFlight = false;

// Pull provider calendar events into CRM activities. Matches against the real
// CRM contacts (so events link to the right person), persists via vApi.
export async function runCalendarSync(background = false): Promise<CalendarSyncResult | null> {
  const ep = await waitForEmailProvider();
  if (!ep || !(ep as { pullCalendarEvents?: unknown }).pullCalendarEvents) return null;
  if (calInFlight) return null;
  calInFlight = true;
  emitSync({ phase: 'start', source: 'calendar', quiet: background });
  try {
    const contacts = await fetchAllCrmContacts();
    // Flush deletes that didn't reach the provider (deleted while disconnected /
    // failed) BEFORE the pull, so the pull can't re-import an event we're removing.
    try { await flushPendingCalDeletes(); } catch (e) { console.error('[providerSync] calendar delete flush failed', e); }
    const res = await pullProviderCalendar(contacts);
    const imported = res.imported || 0;
    let updated = res.updated || 0;
    // Self-heal CRM → provider: push any pushable activity that never reached
    // the provider (created/edited while disconnected, or a failed push) so
    // calendar two-way sync converges instead of silently diverging. Runs after
    // the pull (provider wins on provider-side changes; this catches the rest).
    try {
      const rec = await reconcileCalendarPush(contacts as Array<{ id?: string; name?: string; email?: string | null }>);
      updated += rec.pushed; // count pushes toward the calendar "events" tally
    } catch (e) { console.error('[providerSync] calendar push reconcile failed', e); }
    emitSync({ phase: 'done', source: 'calendar', imported, updated, quiet: background });
    return { imported, updated };
  } catch (e) {
    console.error('[providerSync] calendar pull failed', e);
    emitSync({ phase: 'error', source: 'calendar', quiet: background });
    return null;
  } finally {
    calInFlight = false;
  }
}

export interface EmailSyncResult { newCount: number }

type RawInboxItem = { contactEmail?: string; msgId?: string };

// Pull recent unread inbox so it's warm everywhere (Dashboard/Inbox) and the
// pill can report new mail. Read-only — email isn't persisted as CRM records.
// The count is filtered the SAME way the Inbox view filters (only mail from a
// CRM contact, excluding dismissed) so "N New Emails" matches what the user
// will actually see in the Inbox — not every message in the mailbox.
export async function runEmailSync(background = false): Promise<EmailSyncResult | null> {
  const ep = await waitForEmailProvider();
  const fetchRecentInbox = (ep as { fetchRecentInbox?: (n: number) => Promise<unknown> })?.fetchRecentInbox;
  if (!fetchRecentInbox) return null;
  if (emailInFlight) return null;
  emailInFlight = true;
  emitSync({ phase: 'start', source: 'email', quiet: background });
  try {
    const got = await fetchRecentInbox(20);
    const items = (Array.isArray(got) ? got : []) as RawInboxItem[];
    // Build the set of CRM contact emails (top-level + sub-people), mirroring
    // useProviderInbox's filter.
    const crmEmails = new Set<string>();
    (await fetchAllCrmContacts()).forEach((c) => {
      const e = c.email as string | undefined; if (e) crmEmails.add(e.toLowerCase());
      ((c.people as Array<{ email?: string }> | undefined) || []).forEach((p) => { if (p.email) crmEmails.add(p.email.toLowerCase()); });
    });
    const dismissed = readDismissed();
    const newCount = items.filter((i) => {
      const em = (i.contactEmail || '').toLowerCase();
      return !!em && crmEmails.has(em) && !(i.msgId && dismissed.has(i.msgId));
    }).length;
    emitSync({ phase: 'done', source: 'email', newCount, quiet: background });
    return { newCount };
  } catch (e) {
    console.error('[providerSync] inbox pull failed', e);
    emitSync({ phase: 'error', source: 'email', quiet: background });
    return null;
  } finally {
    emailInFlight = false;
  }
}

export interface AllProviderSyncResult {
  contacts: Awaited<ReturnType<typeof runContactSync>>;
  calendar: CalendarSyncResult | null;
  email: EmailSyncResult | null;
}

// Run all three concurrently. Each emits its own pill lifecycle; the pill
// aggregates them. One failing never blocks the others.
export async function runAllProviderSync(opts: { providerKey: string; background?: boolean }): Promise<AllProviderSyncResult> {
  const bg = !!opts.background;
  const [contacts, calendar, email] = await Promise.all([
    runContactSync(opts).catch((e) => { console.error('[providerSync] contact sync failed', e); return null; }),
    runCalendarSync(bg),
    runEmailSync(bg),
  ]);
  return { contacts, calendar, email };
}
