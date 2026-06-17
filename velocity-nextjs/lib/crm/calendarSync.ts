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

// Linked calendar events whose CRM-side change didn't reach the provider —
// edited while DISCONNECTED, or a push that FAILED — are recorded here so the
// push reconcile knows exactly which to re-push. This is a reliable dirty-
// signal that avoids fragile field-diffing: the provider exposes only an opaque
// etag (no comparable last-modified time), so a field compare could ping-pong
// real calendar events. localStorage so it survives reloads (like the dismissed
// blocklist). Cleared the moment a push succeeds.
const CAL_PENDING_KEY = 'velocity:calPendingPush';
function readPendingCalPush(): Set<string> {
  try { const v = JSON.parse(localStorage.getItem(CAL_PENDING_KEY) || '[]'); return new Set(Array.isArray(v) ? (v as string[]) : []); }
  catch { return new Set(); }
}
function writePendingCalPush(s: Set<string>): void {
  try { localStorage.setItem(CAL_PENDING_KEY, JSON.stringify(Array.from(s))); } catch { /* noop */ }
}
function markPendingCalPush(id?: string | null): void { if (!id) return; const s = readPendingCalPush(); if (!s.has(id)) { s.add(id); writePendingCalPush(s); } }
function clearPendingCalPush(id?: string | null): void { if (!id) return; const s = readPendingCalPush(); if (s.delete(id)) writePendingCalPush(s); }

// Provider events whose DELETE didn't reach the provider — the synced activity
// was deleted in the CRM while disconnected (so there's no activity left to
// reconcile), or the delete failed. Keyed by the provider event id (+ source,
// since the activity that knew them is gone). Flushed BEFORE the next pull so a
// to-be-deleted event can't be re-imported.
interface PendingCalDelete { id: string; source: string | null }
const CAL_PENDING_DELETE_KEY = 'velocity:calPendingDelete';
function readPendingCalDeletes(): PendingCalDelete[] {
  try { const v = JSON.parse(localStorage.getItem(CAL_PENDING_DELETE_KEY) || '[]'); return Array.isArray(v) ? (v as PendingCalDelete[]) : []; }
  catch { return []; }
}
function writePendingCalDeletes(list: PendingCalDelete[]): void {
  try { localStorage.setItem(CAL_PENDING_DELETE_KEY, JSON.stringify(list)); } catch { /* noop */ }
}
function markPendingCalDelete(id?: string | null, source?: string | null): void {
  if (!id) return; const list = readPendingCalDeletes();
  if (!list.some((d) => d.id === id)) { list.push({ id, source: source ?? null }); writePendingCalDeletes(list); }
}
function clearPendingCalDelete(id?: string | null): void {
  if (!id) return; const list = readPendingCalDeletes(); const next = list.filter((d) => d.id !== id);
  if (next.length !== list.length) writePendingCalDeletes(next);
}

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
  // Events we're about to delete at the provider (delete pending / failed) must
  // not be re-imported — skip them here as a safety net for flushPendingCalDeletes.
  const pendingDeleteIds = new Set(readPendingCalDeletes().map((d) => d.id));
  let imported = 0;
  let updated = 0;
  for (const ev of pulled.matched) {
    const xid = provEventId(ev);
    if (!xid || !ev.cid || !ev.d) continue;
    if (pendingDeleteIds.has(xid)) continue; // being deleted at the provider — don't re-import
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
      // The externalId write-back is CRITICAL: if it fails the activity stays
      // unlinked, and the push reconcile would re-create it next sync →
      // DUPLICATE provider event. Retry a few times before giving up (mirrors
      // the contact link-back), and log loudly if it never lands.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await vApi.updateActivity(activity.id, {
            externalId: xid,
            externalEtag: etag ?? null,
            ...(providerSource() ? { source: providerSource() as string } : {}),
          });
          break;
        } catch (e) {
          if (attempt < 2) await new Promise((r) => setTimeout(r, 300));
          else console.error('[calendarSync] CRITICAL: created provider event but could not link it back — duplicate risk on next sync', xid, e);
        }
      }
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
  // Disconnected: a linked event edited offline can't push now — mark it so the
  // reconcile re-pushes it on reconnect.
  if (!providerConnected()) { if (activity.externalId) markPendingCalPush(activity.id); return null; }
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
    clearPendingCalPush(activity.id); // change reached the provider → no longer pending
    return null;
  } catch (e) {
    markPendingCalPush(activity.id); // push failed → retry on the next reconcile
    return calendarErrNote(e);
  }
}

export async function pushActivityDelete(activity: CalActivityish): Promise<string | null> {
  if (!activity.externalId) return null;
  const src = providerSource();
  if (activity.source && src && activity.source !== src) return null;
  // Disconnected: can't delete now, and the activity is about to be gone from
  // the CRM — record the provider event id so the next sync deletes it (before
  // the pull, so it isn't re-imported).
  if (!providerConnected()) { markPendingCalDelete(activity.externalId, activity.source ?? src); return null; }
  const ep = getEmailProvider();
  if (!ep?.deleteCalendarEvent) return null;
  try {
    await ep.deleteCalendarEvent(activity.externalId);
    clearPendingCalDelete(activity.externalId);
    return null;
  } catch (e) {
    // 404/410 = already gone at the provider — that's success for delete.
    const msg = e instanceof Error ? e.message : '';
    if (/404|410|not.?found|deleted/i.test(msg)) { clearPendingCalDelete(activity.externalId); return null; }
    markPendingCalDelete(activity.externalId, activity.source ?? src); // failed → retry on the next sync
    return calendarErrNote(e);
  }
}

// Flush deletes that never reached the provider (deleted while disconnected, or
// a failed delete). Called BEFORE the pull in runCalendarSync so a to-be-
// deleted event can't be re-imported. Cleared on success (404/410 = already
// gone = success). Entries for a provider other than the one connected are left
// for when that provider reconnects.
export async function flushPendingCalDeletes(): Promise<{ deleted: number; note?: string }> {
  const list = readPendingCalDeletes();
  if (!list.length || !providerConnected()) return { deleted: 0 };
  const ep = getEmailProvider();
  if (!ep?.deleteCalendarEvent) return { deleted: 0 };
  const src = providerSource();
  let deleted = 0;
  let note: string | undefined;
  for (const d of list) {
    if (d.source && src && d.source !== src) continue; // different provider connected
    try {
      await ep.deleteCalendarEvent(d.id);
      clearPendingCalDelete(d.id);
      deleted++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (/404|410|not.?found|deleted/i.test(msg)) { clearPendingCalDelete(d.id); deleted++; }
      else { const n = calendarErrNote(e); if (n) note = n; }
    }
  }
  return { deleted, note };
}

// ── PUSH RECONCILE (CRM → provider self-heal) ──────────────────────────
// Mirrors the contact reconcile so calendar two-way sync self-heals instead of
// silently diverging. Push-on-save only fires while connected; a planned,
// schedulable activity created (or whose push failed) WHILE DISCONNECTED never
// reaches the provider, and the pull is one-way (provider → CRM), so without
// this it stays CRM-only forever. Here we (re-)create any pushable activity
// that has no provider link yet, on connect AND on the periodic poll.
//
// Idempotent: only acts on activities with NO externalId, and the create
// write-back is retried (above), so a repeated run can't duplicate. Bounded to
// the same −30/+90 day window as the pull. Edits to ALREADY-LINKED events made
// while disconnected are a separate, narrower case (push-on-save covers edits
// while connected) and are not handled here yet.
export async function reconcileCalendarPush(
  contacts: Array<{ id?: string; name?: string; email?: string | null }>,
): Promise<{ pushed: number; note?: string }> {
  if (!providerConnected()) return { pushed: 0 };
  const ep = getEmailProvider();
  if (!ep?.createCalendarEvent) return { pushed: 0 };

  let acts: CalActivityish[];
  try {
    const res = await vApi.getActivities({
      from: isoDateNDaysFromNow(-PULL_BACK_DAYS),
      to: isoDateNDaysFromNow(PULL_FWD_DAYS),
      limit: 10000,
    }) as { data?: CalActivityish[] };
    acts = res.data ?? [];
  } catch {
    return { pushed: 0 };
  }

  const byId = new Map(contacts.filter((c) => c.id).map((c) => [c.id as string, c]));
  const pending = readPendingCalPush();
  let pushed = 0;
  let note: string | undefined;
  for (const a of acts) {
    if (!a.id) continue;
    const contact = a.cid ? byId.get(a.cid) : undefined;
    if (!a.externalId) {
      // Never reached the provider (created/failed while disconnected) → create.
      // Needs a date to schedule and must be a calendar-eligible type.
      if (!pushable(a) || !(a.dt || a.d)) continue;
      const n = await pushActivityCreate(a, contact ?? null);
      if (n) note = n; else pushed++;
    } else if (pending.has(a.id)) {
      // Already linked but edited offline / push failed → re-push. pushActivity-
      // Update routes to update / delete (if no longer planned) and clears the
      // pending marker on success. The pull ran first, so any provider-side
      // change already won; this catches the remaining CRM-side change.
      const n = await pushActivityUpdate(a, contact ?? null);
      if (n) note = n; else pushed++;
    }
  }
  return { pushed, note };
}
