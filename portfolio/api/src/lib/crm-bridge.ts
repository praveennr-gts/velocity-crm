/**
 * crm-bridge — calls the CRM API from the Portfolio API for lead capture.
 *
 * Today the only consumer is the visitor-registration handler in
 * routes/users.ts, which calls `ensureCrmContactForVisitor` so a new website
 * registration auto-creates (or links to) a CRM contact owned by the agent
 * who owns the broker site the visitor registered on.
 *
 * Design notes for the dev team:
 *   • Loose coupling — the bridge talks to the CRM over HTTP, not via a
 *     shared DB connection. Either service can move to a separate Postgres
 *     instance later with no code changes here.
 *   • Failure isolation — every call is wrapped to swallow errors. A CRM
 *     outage must NEVER break visitor registration.
 *   • Dedup-by-email — if a CRM contact with the same email already exists
 *     for the agent, we link rather than duplicate. Mirrors the dedup
 *     semantics of the Google Contacts sync.
 *   • Production swap — the dev-mode org/agent headers below get replaced
 *     by a service-to-service token when real auth ships. Everything else
 *     stays.
 */
import { env } from './env.js';

type CrmContactSummary = { id: string; email: string | null; name: string };

/**
 * Look up a CRM contact for this agent by email. Returns the first exact
 * match (case-insensitive) or null. Uses the existing list endpoint with
 * its full-text search; we then verify the exact email locally because FTS
 * is fuzzy.
 */
async function findCrmContactByEmail(email: string): Promise<CrmContactSummary | null> {
  const url = new URL('/contacts', env.CRM_API_BASE);
  url.searchParams.set('search', email);
  url.searchParams.set('limit', '20');
  const res = await fetch(url.toString(), {
    headers: {
      'Accept':         'application/json',
      'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
      'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
    },
  });
  if (!res.ok) {
    throw new Error(`CRM list contacts failed: ${res.status} ${await res.text().catch(() => '')}`);
  }
  const body = await res.json() as { data?: Array<{ id: string; email: string | null; name: string }> };
  const target = email.trim().toLowerCase();
  const match = (body.data || []).find(c => (c.email || '').trim().toLowerCase() === target);
  return match ?? null;
}

/**
 * Create a CRM contact via POST /contacts with status='New' and the visitor's
 * registration metadata. Returns the new contact's id, or throws on failure.
 */
async function createCrmContact(args: {
  name:  string;
  email: string;
  phone?: string | null;
}): Promise<{ id: string }> {
  const res = await fetch(new URL('/contacts', env.CRM_API_BASE).toString(), {
    method: 'POST',
    headers: {
      'Accept':         'application/json',
      'Content-Type':   'application/json',
      'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
      'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
    },
    body: JSON.stringify({
      displayAs:  'person',
      name:       args.name,
      email:      args.email,
      phone1:     args.phone ?? null,
      phone1Type: args.phone ? 'mobile' : null,
      status:     'New',
      // Optional: flag the source as Portfolio so the agent can filter on it.
      // The CRM contact schema accepts arbitrary tags via the leads/tags
      // table; for now keep status='New' and let a subsequent UI pass add
      // a "Source: Portfolio Registration" badge if needed.
    }),
  });
  if (!res.ok) {
    throw new Error(`CRM create contact failed: ${res.status} ${await res.text().catch(() => '')}`);
  }
  const body = await res.json() as { id: string };
  return { id: body.id };
}

/**
 * Log a 'Web' activity on a CRM contact's timeline. Used to record a
 * Portfolio-website system event (e.g. registration, saved listing) so the
 * Last Action column on the contacts list shows the globe icon + today's
 * date + the subtype label.
 *
 * Best-effort. Silently swallows failures so a CRM hiccup doesn't break
 * whatever portfolio operation triggered the log.
 */
async function logCrmWebActivity(args: {
  contactId: string;
  subtype:   string;       // Short label shown in Last Action ("Registered")
  subject?:  string | null;// Longer description ("Registered on Affinity Real Estate")
}): Promise<void> {
  const today = new Date();
  const isoDate = today.toISOString().slice(0, 10);  // YYYY-MM-DD
  try {
    const res = await fetch(new URL('/activities', env.CRM_API_BASE).toString(), {
      method: 'POST',
      headers: {
        'Accept':         'application/json',
        'Content-Type':   'application/json',
        'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
        'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
      },
      body: JSON.stringify({
        contactId: args.contactId,
        type:      'Web',
        subtype:   args.subtype,
        status:    'completed',
        d:         isoDate,
        dt:        today.toISOString(),
        subject:   args.subject ?? null,
        source:    'portfolio',
      }),
    });
    if (!res.ok) {
      throw new Error(`CRM activity create failed: ${res.status} ${await res.text().catch(() => '')}`);
    }
  } catch (err) {
    console.warn('[crm-bridge] logCrmWebActivity failed:', err instanceof Error ? err.message : err);
  }
}

/**
 * Log (or burst-collapse) a Chat activity on a CRM contact's timeline.
 *
 * Why burst-collapse:
 *   A natural visitor↔agent exchange can produce 10+ messages in 60 seconds.
 *   Logging one activity row per message would drown out emails, calls, and
 *   tours in the timeline. Industry pattern (HubSpot, Salesforce) is to
 *   "thread" or "engage-merge" tightly-clustered comms events into a single
 *   row that summarizes the conversation burst. We adopt the same pattern.
 *
 * Collapse rule:
 *   If a Chat activity exists for (contactId, externalId='chat-thread:{listingIdOrDirect}',
 *   direction) with dt within the last BURST_WINDOW_MS, UPDATE that row:
 *     • dt           → latest message timestamp
 *     • subject      → latest message preview (~200 chars)
 *     • message      → full latest message body
 *     • invitees     → bumped count + lastMessageId metadata
 *   Else INSERT a new row.
 *
 * Direction is split (inbound vs outbound) so the timeline reads as a
 * back-and-forth instead of a single mashed-together blob.
 *
 * Best-effort. CRM outage MUST NOT break the chat send — failures are
 * logged and swallowed.
 */
const BURST_WINDOW_MS = 30 * 60 * 1000; // 30 minutes — see CLAUDE.md / migration 0008

function chatThreadKey(listingId: string | null): string {
  // Stable per (contact, thread). 'direct' is the sentinel for null-listing
  // (direct-message) threads — mirrors the website's listing_messages convention.
  return 'chat-thread:' + (listingId || 'direct');
}

function previewBody(body: string, max = 200): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat;
}

type ChatActivityRow = {
  id: string;
  dt: string | null;
  d: string;
  invitees: unknown;
};

async function findRecentChatActivity(args: {
  contactId: string;
  externalId: string;
  direction: 'inbound' | 'outbound';
}): Promise<ChatActivityRow | null> {
  const url = new URL('/activities', env.CRM_API_BASE);
  url.searchParams.set('contactId',  args.contactId);
  url.searchParams.set('type',       'Chat');
  url.searchParams.set('externalId', args.externalId);
  url.searchParams.set('direction',  args.direction);
  url.searchParams.set('limit',      '1');
  const res = await fetch(url.toString(), {
    headers: {
      'Accept':         'application/json',
      'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
      'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
    },
  });
  if (!res.ok) {
    throw new Error(`CRM list activities failed: ${res.status} ${await res.text().catch(() => '')}`);
  }
  const body = await res.json() as { data?: ChatActivityRow[] };
  const row = (body.data || [])[0];
  if (!row) return null;
  // The list endpoint orders by (d DESC, dt DESC), so [0] is the most recent.
  // We still re-check the window here in case the row is older than 30 min.
  const rowMs = row.dt ? new Date(row.dt).getTime() : new Date(row.d).getTime();
  if (Date.now() - rowMs > BURST_WINDOW_MS) return null;
  return row;
}

export async function logCrmChatActivity(args: {
  // Caller supplies visitor email; we resolve to CRM contact via the same
  // dedup-by-email lookup the registration bridge uses. This keeps all
  // CRM-id concerns inside the bridge (listing-messages.ts stays clean).
  visitorEmail:  string;
  listingId:     string | null;        // null → direct thread
  direction:     'inbound' | 'outbound';
  body:          string;
  messageId:     string;
  occurredAt:    string;                // ISO timestamp
}): Promise<void> {
  const externalId = chatThreadKey(args.listingId);
  const isoDate    = args.occurredAt.slice(0, 10); // YYYY-MM-DD
  const preview    = previewBody(args.body);
  // subtype is the human-readable thread label. For per-listing threads we
  // store the raw listingId here (max 40 chars per the activities CHECK);
  // the CRM frontend resolves it to an address for display via LISTING_DATA.
  // For direct threads we store 'Direct message' which renders as-is.
  const threadLabel = args.listingId
    ? args.listingId.slice(0, 40)
    : 'Direct message';

  try {
    // Resolve the CRM contactId. If the visitor isn't yet in CRM (race with
    // registration, or pre-existing visitor on a fresh CRM), we silently
    // skip — the chat message itself is still persisted in listing_messages,
    // and the activity row will pick up on the next message after the
    // contact lands. This is intentional: never block a chat send on the
    // CRM lookup.
    const crmContact = await findCrmContactByEmail(args.visitorEmail);
    if (!crmContact) {
      console.warn('[crm-bridge] logCrmChatActivity: no CRM contact for', args.visitorEmail);
      return;
    }
    const contactId = crmContact.id;

    const existing = await findRecentChatActivity({
      contactId,
      externalId,
      direction:  args.direction,
    });

    if (existing) {
      // ── COLLAPSE: bump the existing burst row ────────────────────────
      const prevMeta = (existing.invitees && typeof existing.invitees === 'object')
        ? existing.invitees as { count?: number }
        : {};
      const nextCount = (prevMeta.count || 1) + 1;
      const res = await fetch(new URL(`/activities/${existing.id}`, env.CRM_API_BASE).toString(), {
        method: 'PATCH',
        headers: {
          'Accept':         'application/json',
          'Content-Type':   'application/json',
          'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
          'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
        },
        body: JSON.stringify({
          d:        isoDate,
          dt:       args.occurredAt,
          subject:  preview,
          message:  args.body,
          // invitees re-purposed as a small metadata stash for chat bursts.
          // Schema-wise it's already JSONB and unused for non-event types.
          invitees: [
            { email: 'chat@meta.local', name: String(nextCount), source: args.messageId },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`CRM patch chat activity failed: ${res.status} ${await res.text().catch(() => '')}`);
      }
      return;
    }

    // ── NEW BURST: insert fresh row ────────────────────────────────────
    const res = await fetch(new URL('/activities', env.CRM_API_BASE).toString(), {
      method: 'POST',
      headers: {
        'Accept':         'application/json',
        'Content-Type':   'application/json',
        'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
        'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
      },
      body: JSON.stringify({
        contactId,
        type:       'Chat',
        subtype:    threadLabel,
        status:     'completed',
        d:          isoDate,
        dt:         args.occurredAt,
        subject:    preview,
        message:    args.body,
        source:     'portfolio',
        direction:  args.direction,
        externalId,
        invitees: [
          { email: 'chat@meta.local', name: '1', source: args.messageId },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`CRM create chat activity failed: ${res.status} ${await res.text().catch(() => '')}`);
    }
  } catch (err) {
    console.warn('[crm-bridge] logCrmChatActivity failed:', err instanceof Error ? err.message : err);
  }
}

/**
 * Create a row in the CRM `leads` table from a visitor's website inquiry
 * (the "Request Information" form on the listing detail page). This is
 * intentionally NOT the same as `ensureCrmContactForVisitor`:
 *
 *   • A chat lead (chat-leads.ts) means the visitor is committing to
 *     becoming a portfolio_user — they get an account and a CRM
 *     *contact* with status='New' so the agent can immediately
 *     correspond with them.
 *
 *   • An inquiry-form lead is unqualified — the visitor just asked a
 *     question. It belongs in the agent's "New Leads" inbox where they
 *     can review and decide whether to convert to a contact. We write
 *     ONLY a `leads` row; no portfolio_user, no portfolio_account, no
 *     CRM contact, no Registered activity.
 *
 * The `source` and `listing` field convention matches the seed data:
 *   • source = 'Property Website' for listing-detail-page submissions
 *   • listing = the listing's display address (free text)
 *
 * Best-effort. Errors are logged and re-thrown so the route layer can
 * tell the visitor "couldn't submit, try again" — unlike the chat
 * bridge, we don't silently swallow because there's no underlying
 * action that succeeded already (compare: a chat message is persisted
 * in listing_messages even if the activity projection fails).
 */
export async function createCrmLeadInquiry(args: {
  name:    string;
  email:   string;
  phone?:  string | null;
  message?: string | null;
  source:  string;       // 'Property Website' | 'Broker Website' | …
  listing?: string | null; // human-readable listing label (address)
}): Promise<{ id: string }> {
  const res = await fetch(new URL('/leads', env.CRM_API_BASE).toString(), {
    method: 'POST',
    headers: {
      'Accept':         'application/json',
      'Content-Type':   'application/json',
      'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
      'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
    },
    body: JSON.stringify({
      name:    args.name,
      email:   args.email,
      phone:   args.phone ?? null,
      source:  args.source,
      message: args.message ?? null,
      listing: args.listing ?? null,
      status:  'new',
    }),
  });
  if (!res.ok) {
    throw new Error(`CRM create lead failed: ${res.status} ${await res.text().catch(() => '')}`);
  }
  const body = await res.json() as { id: string };
  return { id: body.id };
}

/**
 * The single function callers use. On visitor registration, call this with
 * the new visitor's identity. Outcomes:
 *   • dedup hit  → returns { contactId, created: false }
 *   • dedup miss → creates the contact, returns { contactId, created: true }
 *   • CRM down   → logs the error, returns null. Caller must NOT fail the
 *                  registration because of this.
 *
 * In both create and dedup-hit cases we log a 'Registered' Web activity on
 * the contact's timeline so the agent's Last Action column shows the event
 * (globe icon + today + 'Registered'). On dedup hit this surfaces re-engagement.
 */
export async function ensureCrmContactForVisitor(args: {
  name:  string | null;
  email: string;
  phone: string | null;
  siteDisplayName?: string | null;
}): Promise<{ contactId: string; created: boolean } | null> {
  try {
    const existing = await findCrmContactByEmail(args.email);
    let contactId: string;
    let created = false;
    if (existing) {
      contactId = existing.id;
    } else {
      const newContact = await createCrmContact({
        name:  args.name && args.name.trim().length > 0 ? args.name : args.email,
        email: args.email,
        phone: args.phone,
      });
      contactId = newContact.id;
      created = true;
    }
    // Fire-and-forget activity log. Failure here does not affect the
    // registration response — the contact link is what matters.
    await logCrmWebActivity({
      contactId,
      subtype: 'Registered',
      subject: args.siteDisplayName
        ? `Registered on ${args.siteDisplayName}`
        : 'Registered on Portfolio website',
    });
    return { contactId, created };
  } catch (err) {
    console.warn('[crm-bridge] ensureCrmContactForVisitor failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Fetch a CRM agent's public-safe profile (name + initials + email)
 * for display on the visitor side. Used by the chat drawer to show the
 * real agent's name + avatar above their messages instead of the static
 * placeholder. Errors return null; the visitor UI falls back to a
 * default avatar in that case.
 */
export async function fetchCrmAgent(id: string): Promise<{
  id: string; name: string; email: string | null; initials: string | null;
} | null> {
  try {
    const url = new URL('/agents/' + encodeURIComponent(id), env.CRM_API_BASE);
    const res = await fetch(url.toString(), {
      headers: {
        'Accept':         'application/json',
        'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
        'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
      },
    });
    if (!res.ok) return null;
    const body = await res.json() as { id?: string; name?: string; email?: string | null; initials?: string | null };
    if (!body || !body.id) return null;
    return {
      id:       body.id,
      name:     body.name || '',
      email:    body.email ?? null,
      initials: body.initials ?? null,
    };
  } catch (err) {
    console.warn('[crm-bridge] fetchCrmAgent failed:', err instanceof Error ? err.message : err);
    return null;
  }
}
