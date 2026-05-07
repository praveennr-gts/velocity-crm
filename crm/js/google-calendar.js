// ── Google Calendar Integration ──────────────────────────────
// Reuses the OAuth token established by gmail.js (same Google account,
// same gapi.client). Calendar scope is added in config.js so signing in
// to Gmail also authorizes Calendar — no separate sign-in needed.
//
// This module provides:
//   - listCalendarEvents(timeMin, timeMax)  → fetch events in a range
//   - createCalendarEvent(activity)         → push a CRM activity to Google
//   - updateCalendarEvent(googleId, activity) → update existing
//   - deleteCalendarEvent(googleId)         → remove from Google
//   - mapActivityToEvent(activity, contact) → format CRM record → Google
//   - mapEventToActivity(event)             → format Google event → CRM
//
// All functions assume gapi.client is initialized via gmail.js's ensureGapi()
// and a valid access token is set. They throw if not authenticated.

const GCAL_API_BASE = "https://www.googleapis.com/calendar/v3";

// Lazy-load the calendar discovery doc into gapi.client. Safe to call
// multiple times — short-circuits if already loaded.
let _calLoaded = false;
async function ensureCalApi() {
  if (_calLoaded) return;
  if (typeof gapi === "undefined" || !gapi.client) {
    throw new Error("Google API client not initialized — sign in to Gmail first");
  }
  await gapi.client.load("calendar", "v3");
  _calLoaded = true;
}

function _requireAuth() {
  // gmailAccessToken is module-scoped in gmail.js but gapi.client.getToken()
  // exposes it across files via the shared client.
  const tok = (typeof gapi !== "undefined" && gapi.client && gapi.client.getToken && gapi.client.getToken()) || null;
  if (!tok || !tok.access_token) {
    throw new Error("Not authenticated with Google — sign in via Gmail to enable Calendar sync");
  }
}

// List events on the primary calendar between timeMin and timeMax (ISO
// strings). Returns the raw Google event objects; map via mapEventToActivity
// to convert to CRM format.
async function listCalendarEvents(timeMin, timeMax, opts = {}) {
  _requireAuth();
  await ensureCalApi();
  const params = {
    calendarId: "primary",
    timeMin: timeMin instanceof Date ? timeMin.toISOString() : timeMin,
    timeMax: timeMax instanceof Date ? timeMax.toISOString() : timeMax,
    singleEvents: true, // expand recurring events
    orderBy: "startTime",
    maxResults: opts.maxResults || 250
  };
  const resp = await gapi.client.calendar.events.list(params);
  return resp.result.items || [];
}

// Create an event on the primary calendar from a CRM activity record.
// Returns the created Google event (includes the new event id).
async function createCalendarEvent(activity, contact) {
  _requireAuth();
  await ensureCalApi();
  const event = mapActivityToEvent(activity, contact);
  const resp = await gapi.client.calendar.events.insert({
    calendarId: "primary",
    sendUpdates: activity.sendInvites ? "all" : "none",
    resource: event
  });
  return resp.result;
}

// Update an existing event by id. activity is the CRM record; googleId
// is the Google Calendar event id (stored on activity.googleEventId).
async function updateCalendarEvent(googleId, activity, contact) {
  _requireAuth();
  await ensureCalApi();
  const event = mapActivityToEvent(activity, contact);
  const resp = await gapi.client.calendar.events.update({
    calendarId: "primary",
    eventId: googleId,
    sendUpdates: activity.sendInvites ? "all" : "none",
    resource: event
  });
  return resp.result;
}

async function deleteCalendarEvent(googleId, sendUpdates = "none") {
  _requireAuth();
  await ensureCalApi();
  await gapi.client.calendar.events.delete({
    calendarId: "primary",
    eventId: googleId,
    sendUpdates
  });
}

// ── Mapping helpers ─────────────────────────────────────────
// Convert a CRM activity record to a Google Calendar event resource.
// activity: { t, dt, d, duration, subject, m, location, invitees, ... }
// contact:  { id, name, email, ... } — used as default attendee
function mapActivityToEvent(activity, contact) {
  const summary = activity.subject || (activity.t + " — " + (contact?.name || "")).trim();
  const start = _activityStart(activity);
  const durationMin = activity.duration || _defaultDurationFor(activity.t);
  const end = new Date(start.getTime() + durationMin * 60 * 1000);
  const attendees = [];
  if (Array.isArray(activity.invitees)) {
    activity.invitees.forEach(inv => {
      if (inv.email) attendees.push({ email: inv.email, displayName: inv.name || undefined });
    });
  }
  const event = {
    summary,
    description: activity.m || "",
    location: activity.location || "",
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
    extendedProperties: {
      private: {
        velocityActivityId: activity.id || "",
        velocityContactId: activity.cid || "",
        velocityActionType: activity.t || ""
      }
    }
  };
  if (attendees.length) event.attendees = attendees;
  return event;
}

// Convert a Google Calendar event to a CRM activity record. If the event
// was originally created by Velocity (extendedProperties marker), preserve
// the original CRM ids; otherwise mint a new activity from the event.
function mapEventToActivity(event) {
  const priv = (event.extendedProperties && event.extendedProperties.private) || {};
  const startDt = event.start?.dateTime || (event.start?.date ? event.start.date + "T09:00:00" : null);
  const endDt = event.end?.dateTime || (event.end?.date ? event.end.date + "T10:00:00" : null);
  const d = startDt ? startDt.slice(0, 10) : "";
  const duration = startDt && endDt
    ? Math.round((new Date(endDt) - new Date(startDt)) / 60000)
    : 60;
  const t = priv.velocityActionType || _inferTypeFromEvent(event);
  return {
    id: priv.velocityActivityId || ("gcal_" + event.id),
    cid: priv.velocityContactId || null,
    t,
    sub: "Scheduled",
    status: "planned",
    d,
    dt: startDt || "",
    duration,
    subject: event.summary || "",
    m: event.description || "",
    location: event.location || "",
    googleEventId: event.id,
    googleEventEtag: event.etag,
    invitees: (event.attendees || []).map(a => ({
      email: a.email,
      name: a.displayName || a.email,
      source: "guest"
    }))
  };
}

function _activityStart(activity) {
  if (activity.dt) return new Date(activity.dt);
  if (activity.d) return new Date(activity.d + "T09:00:00");
  return new Date();
}

function _defaultDurationFor(actionType) {
  if (actionType === "Meeting") return 30;
  if (actionType === "Tour") return 45;
  if (actionType === "Call") return 15;
  if (actionType === "Task") return 30;
  return 30;
}

// Best-effort: when a Google event was NOT created by Velocity, infer the
// activity type from the event's summary text. Falls back to "Meeting".
function _inferTypeFromEvent(event) {
  const s = (event.summary || "").toLowerCase();
  if (s.includes("call") || s.includes("phone")) return "Call";
  if (s.includes("tour") || s.includes("showing") || s.includes("walkthrough")) return "Tour";
  if (s.includes("meeting") || s.includes("consult")) return "Meeting";
  return "Meeting";
}

// Pull Google Calendar events for a default range and bucket them by
// matched contact id. Returns:
//   {
//     matched:   Array of activity records keyed by cid (have a CRM contact match),
//     orphaned:  Array of activity records with no contact match (kept for future
//                full-calendar view, but currently not stored against any contact),
//     range:     { from, to }
//   }
//
// Matching strategy:
//   1. If event has extendedProperties.private.velocityContactId, use that.
//   2. Else, scan event.attendees[].email and match any against a contact's
//      email (or sub-people emails). First hit wins.
async function pullGoogleCalendarEvents(contacts, opts = {}) {
  _requireAuth();
  await ensureCalApi();
  const now = new Date();
  const from = opts.from || new Date(now.getTime() - 30 * 24 * 3600 * 1000);
  const to = opts.to || new Date(now.getTime() + 90 * 24 * 3600 * 1000);
  const events = await listCalendarEvents(from, to, { maxResults: 250 });

  // Build email → contactId index for fast attendee lookup, and a Set of
  // valid contact ids so we can ignore stale `velocityContactId` markers
  // that point at contacts that no longer exist (e.g., test data, deleted
  // contacts).
  const emailToCid = new Map();
  const validCids = new Set();
  (contacts || []).forEach(c => {
    validCids.add(c.id);
    if (c.email) emailToCid.set(c.email.toLowerCase(), c.id);
    (c.people || []).forEach(p => {
      if (p.email) emailToCid.set(p.email.toLowerCase(), c.id);
    });
  });

  const matched = [];
  const orphaned = [];
  events.forEach(ev => {
    const act = mapEventToActivity(ev);
    // Resolve contact id
    const priv = (ev.extendedProperties && ev.extendedProperties.private) || {};
    let cid = priv.velocityContactId || null;
    // If the stamped cid doesn't correspond to a current contact, ignore it
    // and fall through to attendee matching (or orphan).
    if (cid && !validCids.has(cid)) cid = null;
    if (!cid && Array.isArray(ev.attendees)) {
      for (const a of ev.attendees) {
        if (a.email) {
          const hit = emailToCid.get(a.email.toLowerCase());
          if (hit) { cid = hit; break; }
        }
      }
    }
    if (cid) {
      act.cid = cid;
      matched.push(act);
    } else {
      orphaned.push(act);
    }
  });

  return { matched, orphaned, range: { from, to } };
}

// Expose to window for cross-file use (consistent with other Velocity
// integrations — gmail.js uses the same pattern).
Object.assign(window, {
  listCalendarEvents,
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  pullGoogleCalendarEvents,
  mapActivityToEvent,
  mapEventToActivity
});
