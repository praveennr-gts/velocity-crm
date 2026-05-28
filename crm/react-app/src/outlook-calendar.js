// ── Outlook / Microsoft Graph Calendar Integration ─────────
// Mirrors the shape of google-calendar.js so app.jsx can call a single
// abstracted set of functions regardless of which provider is active.
// Uses the existing graphFetch helper from outlook.js (and its MSAL token
// management) — no separate auth flow.
//
// Scope required: Calendars.ReadWrite (added in config.js).
//
// Exposed:
//   - outlookListCalendarEvents(timeMin, timeMax)
//   - outlookCreateCalendarEvent(activity, contact)
//   - outlookUpdateCalendarEvent(eventId, activity, contact)
//   - outlookDeleteCalendarEvent(eventId)
//   - outlookPullCalendarEvents(contacts, opts)

async function outlookListCalendarEvents(timeMin, timeMax, opts = {}) {
  const start = (timeMin instanceof Date ? timeMin : new Date(timeMin)).toISOString();
  const end = (timeMax instanceof Date ? timeMax : new Date(timeMax)).toISOString();
  // Microsoft Graph: /me/calendarView returns events expanded across
  // a date range (handles recurrences). Limit fields to keep payload small.
  const url =
    "/me/calendarView?startDateTime=" + encodeURIComponent(start) +
    "&endDateTime=" + encodeURIComponent(end) +
    "&$top=" + (opts.maxResults || 250) +
    "&$orderby=start/dateTime";
  const data = await graphFetch(url);
  return data.value || [];
}

async function outlookCreateCalendarEvent(activity, contact) {
  const body = _activityToGraphEvent(activity, contact);
  const created = await graphFetch("/me/events", {
    method: "POST",
    body: JSON.stringify(body)
  });
  return created;
}

async function outlookUpdateCalendarEvent(eventId, activity, contact) {
  const body = _activityToGraphEvent(activity, contact);
  const updated = await graphFetch("/me/events/" + encodeURIComponent(eventId), {
    method: "PATCH",
    body: JSON.stringify(body)
  });
  return updated;
}

async function outlookDeleteCalendarEvent(eventId) {
  await graphFetch("/me/events/" + encodeURIComponent(eventId), { method: "DELETE" });
}

async function outlookPullCalendarEvents(contacts, opts = {}) {
  const now = new Date();
  const from = opts.from || new Date(now.getTime() - 30 * 24 * 3600 * 1000);
  const to = opts.to || new Date(now.getTime() + 90 * 24 * 3600 * 1000);
  const events = await outlookListCalendarEvents(from, to, { maxResults: 250 });

  const emailToCid = new Map();
  (contacts || []).forEach(c => {
    if (c.email) emailToCid.set(c.email.toLowerCase(), c.id);
    (c.people || []).forEach(p => {
      if (p.email) emailToCid.set(p.email.toLowerCase(), c.id);
    });
  });

  const matched = [];
  const orphaned = [];
  events.forEach(ev => {
    const act = _graphEventToActivity(ev);
    let cid = null;
    // Outlook stores extension data via singleValueExtendedProperties; for
    // simplicity we match by attendee email instead.
    if (Array.isArray(ev.attendees)) {
      for (const a of ev.attendees) {
        const e = a.emailAddress?.address;
        if (e) {
          const hit = emailToCid.get(e.toLowerCase());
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

// ── Mapping helpers ─────────────────────────────────────────
function _activityToGraphEvent(activity, contact) {
  const summary = activity.subject || (activity.t + " — " + (contact?.name || "")).trim();
  const start = activity.dt
    ? new Date(activity.dt)
    : (activity.d ? new Date(activity.d + "T09:00:00") : new Date());
  const durationMin = activity.duration || _outlookDefaultDuration(activity.t);
  const end = new Date(start.getTime() + durationMin * 60 * 1000);
  const attendees = [];
  if (Array.isArray(activity.invitees)) {
    activity.invitees.forEach(inv => {
      if (inv.email) {
        attendees.push({
          emailAddress: { address: inv.email, name: inv.name || inv.email },
          type: "required"
        });
      }
    });
  }
  const event = {
    subject: summary,
    body: { contentType: "text", content: activity.m || "" },
    start: { dateTime: start.toISOString().replace("Z", ""), timeZone: "UTC" },
    end: { dateTime: end.toISOString().replace("Z", ""), timeZone: "UTC" },
    location: activity.location ? { displayName: activity.location } : undefined
  };
  if (attendees.length) event.attendees = attendees;
  return event;
}

function _graphEventToActivity(event) {
  const startStr = event.start?.dateTime || "";
  const endStr = event.end?.dateTime || "";
  const startISO = startStr ? (startStr.endsWith("Z") ? startStr : startStr + "Z") : "";
  const endISO = endStr ? (endStr.endsWith("Z") ? endStr : endStr + "Z") : "";
  const d = startISO ? startISO.slice(0, 10) : "";
  const duration = startISO && endISO
    ? Math.round((new Date(endISO) - new Date(startISO)) / 60000)
    : 60;
  const t = _inferOutlookType(event);
  return {
    id: "outlook_" + event.id,
    cid: null,
    t,
    sub: "Scheduled",
    status: "planned",
    d,
    dt: startISO ? startISO.slice(0, 19) : "",
    duration,
    subject: event.subject || "",
    m: (event.body && event.body.content) ? _stripHtml(event.body.content) : "",
    location: event.location?.displayName || "",
    outlookEventId: event.id,
    outlookEtag: event["@odata.etag"],
    invitees: (event.attendees || []).map(a => ({
      email: a.emailAddress?.address,
      name: a.emailAddress?.name || a.emailAddress?.address,
      source: "guest"
    }))
  };
}

function _outlookDefaultDuration(actionType) {
  if (actionType === "Meeting") return 30;
  if (actionType === "Tour") return 45;
  if (actionType === "Call") return 15;
  if (actionType === "Task") return 30;
  return 30;
}

function _inferOutlookType(event) {
  const s = (event.subject || "").toLowerCase();
  if (s.includes("call") || s.includes("phone")) return "Call";
  if (s.includes("tour") || s.includes("showing") || s.includes("walkthrough")) return "Tour";
  if (s.includes("meeting") || s.includes("consult")) return "Meeting";
  return "Meeting";
}

// Outlook returns event body as HTML. Strip tags for plain-text storage on
// the CRM side.
function _stripHtml(html) {
  if (!html) return "";
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return (tmp.textContent || tmp.innerText || "").trim();
}

Object.assign(window, {
  outlookListCalendarEvents,
  outlookCreateCalendarEvent,
  outlookUpdateCalendarEvent,
  outlookDeleteCalendarEvent,
  outlookPullCalendarEvents
});
