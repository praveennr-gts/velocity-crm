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
