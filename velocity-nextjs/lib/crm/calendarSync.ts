"use client";
// Two-way calendar sync between CRM activities and the connected
// provider (Google Calendar / Outlook via public/oauth/*-calendar.js).
//
// PULL (provider → CRM): pullProviderCalendar(contacts)
//   emailProvider.pullCalendarEvents() maps provider events to CRM
//   activity shape and buckets them matched/orphaned (-30/+90 days,
//   matching by extendedProperties marker then attendee email — see
//   public/oauth/google-calendar.js). Matched events persist into
//   /activities deduped by externalId (the provider event id):
//     new id → POST, changed etag → PATCH, unchanged → skip.
//   Orphans (no contact match) are returned for display, not persisted —
//   same decision as the original's gCalOrphans.
//
// PUSH (CRM → provider): pushActivityCreate / Update / Delete
//   Best-effort, same contract as contact sync: never throws; returns a
//   user-facing note when something needs attention (missing Calendar
//   scope), else null. Only planned, schedulable activity types
//   (Call/Tour/Meeting/Task) become calendar events.
//
// Loop safety: pushes stamp the provider event with the CRM activity id
// (extendedProperties.private.velocityActivityId) and store the provider
// event id back on the activity (externalId), so the next pull sees the
// etag/externalId match and skips re-importing what we just pushed.

import { vApi, type ActivityToApiInput } from '@/lib/crm/client';
import {
  getEmailProvider, providerConnected, providerSource,
  type ProviderCalActivity,
} from '@/lib/crm/providerClient';

const SCHEDULABLE = new Set(['Call', 'Tour', 'Meeting', 'Task']);
const PULL_BACK_DAYS = 30;
const PULL_FWD_DAYS = 90;

export interface CalPullResult {
  imported: number;
  updated: number;
  orphans: ProviderCalActivity[];
  note?: string;
}

export interface CalActivityish {
  id?: string;
  cid?: string;
  t?: string;
  sub?: string;
  status?: string;
  d?: string;
  dt?: string;
  duration?: number | null;
  subject?: string;
  m?: string;
  l?: string;
  location?: string;
  invitees?: Array<{ email?: string; name?: string; source?: string }>;
  source?: string;
  externalId?: string | null;
  externalEtag?: string | null;
  sendInvites?: boolean;
}

const provEventId = (a: ProviderCalActivity): string | undefined => a.googleEventId || a.outlookEventId;
const provEtag = (a: ProviderCalActivity): string | undefined => a.googleEventEtag || a.outlookEtag;

// Backend dt validation only accepts UTC ISO ("…Z"). Google events carry
// an offset; Outlook's mapped dt is UTC but zone-less. Normalize both.
const toUtcIso = (dt?: string | null): string | null => {
  if (!dt) return null;
  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(dt);
  const d = new Date(hasZone ? dt : dt + 'Z');
  return isNaN(d.getTime()) ? null : d.toISOString();
};

const isoDateNDaysFromNow = (days: number): string =>
  new Date(Date.now() + days * 24 * 3600 * 1000).toISOString().slice(0, 10);

// 403 / insufficient-scope → actionable note; anything else stays silent
// (console only) because push/pull are best-effort.
const calendarErrNote = (e: unknown): string | null => {
  const msg = e instanceof Error ? e.message : JSON.stringify(e ?? '');
  if (/403|insufficient|scope|permission/i.test(msg)) {
    return 'Your connected account needs Calendar access — reconnect to grant it.';
  }
  console.error('[calendarSync]', e);
  return null;
};

const cleanInvitees = (
  inv?: Array<{ email?: string; name?: string; source?: string }>,
): Array<{ email: string; name?: string; source?: string }> | undefined => {
  const ok = (inv || []).filter((i): i is { email: string; name?: string; source?: string } =>
    !!i.email && /\S+@\S+\.\S+/.test(i.email));
  return ok.length ? ok : undefined;
};

const eventToApiFields = (ev: ProviderCalActivity, src: string | null): ActivityToApiInput => ({
  cid: ev.cid || undefined,
  t: ev.t,
  sub: ev.sub,
  status: ev.status,
  d: ev.d,
  dt: toUtcIso(ev.dt) ?? undefined,
  duration: ev.duration != null ? Math.min(1440, Math.max(0, Math.round(ev.duration))) : null,
  subject: ev.subject,
  m: ev.m,
  l: ev.location,
  invitees: cleanInvitees(ev.invitees) ?? null,
  ...(src ? { source: src } : {}),
  externalId: provEventId(ev) ?? null,
  externalEtag: provEtag(ev) ?? null,
});

// ── PULL ──────────────────────────────────────────────────────────────
export async function pullProviderCalendar(contacts: unknown[]): Promise<CalPullResult> {
  if (!providerConnected()) return { imported: 0, updated: 0, orphans: [] };
  const ep = getEmailProvider();
  if (!ep?.pullCalendarEvents) return { imported: 0, updated: 0, orphans: [] };

  let pulled;
  try {
    pulled = await ep.pullCalendarEvents(contacts);
  } catch (e) {
    return { imported: 0, updated: 0, orphans: [], note: calendarErrNote(e) ?? 'Calendar pull failed.' };
  }

  // Existing provider-linked activities in the same window, keyed by
  // externalId. If this lookup fails we bail rather than risk duplicate
  // imports.
  let existing: Array<{ id: string; externalId?: string | null; externalEtag?: string | null }>;
  try {
    const res = await vApi.getActivities({
      from: isoDateNDaysFromNow(-PULL_BACK_DAYS),
      to: isoDateNDaysFromNow(PULL_FWD_DAYS),
      limit: 10000,
    }) as { data?: Array<{ id: string; externalId?: string | null; externalEtag?: string | null }> };
    existing = res.data ?? [];
  } catch {
    return { imported: 0, updated: 0, orphans: pulled.orphaned, note: 'Could not load activities — calendar import skipped.' };
  }
  const byExternal = new Map(existing.filter((a) => a.externalId).map((a) => [a.externalId as string, a]));

  const src = providerSource();
  let imported = 0;
  let updated = 0;
  for (const ev of pulled.matched) {
    const xid = provEventId(ev);
    if (!xid || !ev.cid || !ev.d) continue;
    const found = byExternal.get(xid);
    try {
      if (!found) {
        await vApi.createActivity(eventToApiFields(ev, src));
        imported++;
      } else if (provEtag(ev) && found.externalEtag !== provEtag(ev)) {
        // Provider-side edit — provider wins for provider-sourced rows.
        await vApi.updateActivity(found.id, eventToApiFields(ev, src));
        updated++;
      }
    } catch (e) {
      console.error('[calendarSync] persist failed for event', xid, e);
    }
  }
  return { imported, updated, orphans: pulled.orphaned };
}

// ── PUSH ──────────────────────────────────────────────────────────────
// Only planned, schedulable types become provider events. `activity.id`
// must be the SERVER id (call after createActivity resolves) so the
// externalId write-back lands on the right row.
const pushable = (a: CalActivityish): boolean =>
  !!a.t && SCHEDULABLE.has(a.t) && (a.status ?? 'planned') === 'planned';

export async function pushActivityCreate(
  activity: CalActivityish,
  contact?: { id?: string; name?: string; email?: string | null } | null,
): Promise<string | null> {
  if (!providerConnected() || !pushable(activity)) return null;
  const ep = getEmailProvider();
  if (!ep?.createCalendarEvent) return null;
  try {
    const ev = await ep.createCalendarEvent(activity, contact ?? undefined) as Record<string, unknown>;
    const xid = (ev?.id as string) || undefined;
    const etag = (ev?.etag as string) || (ev?.['@odata.etag'] as string) || undefined;
    if (xid && activity.id) {
      try {
        await vApi.updateActivity(activity.id, {
          externalId: xid,
          externalEtag: etag ?? null,
          ...(providerSource() ? { source: providerSource() as string } : {}),
        });
      } catch { /* marker write-back is best-effort */ }
    }
    return null;
  } catch (e) {
    return calendarErrNote(e);
  }
}

export async function pushActivityUpdate(
  activity: CalActivityish,
  contact?: { id?: string; name?: string; email?: string | null } | null,
): Promise<string | null> {
  if (!providerConnected()) return null;
  const ep = getEmailProvider();
  // Linked to a different provider than the one connected → leave it be.
  const src = providerSource();
  if (activity.externalId && activity.source && src && activity.source !== src) return null;
  if (!activity.externalId) {
    // Not yet on the calendar — planned schedulables get created (e.g.
    // a Task whose date just got set).
    return pushActivityCreate(activity, contact);
  }
  if (!pushable(activity)) {
    // No longer planned (completed/cancelled) — remove from calendar.
    return pushActivityDelete(activity);
  }
  if (!ep?.updateCalendarEvent) return null;
  try {
    const ev = await ep.updateCalendarEvent(activity.externalId, activity, contact ?? undefined) as Record<string, unknown>;
    const etag = (ev?.etag as string) || (ev?.['@odata.etag'] as string) || undefined;
    if (etag && activity.id) {
      try { await vApi.updateActivity(activity.id, { externalEtag: etag }); } catch { /* best-effort */ }
    }
    return null;
  } catch (e) {
    return calendarErrNote(e);
  }
}

export async function pushActivityDelete(activity: CalActivityish): Promise<string | null> {
  if (!providerConnected() || !activity.externalId) return null;
  const src = providerSource();
  if (activity.source && src && activity.source !== src) return null;
  const ep = getEmailProvider();
  if (!ep?.deleteCalendarEvent) return null;
  try {
    await ep.deleteCalendarEvent(activity.externalId);
    return null;
  } catch (e) {
    // 404/410 = already gone at the provider — that's success for delete.
    const msg = e instanceof Error ? e.message : '';
    if (/404|410|not.?found|deleted/i.test(msg)) return null;
    return calendarErrNote(e);
  }
}
