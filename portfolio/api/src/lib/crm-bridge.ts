/**
 * crm-bridge — HTTP bridge from the Portfolio API to the Velocity CRM services.
 *
 * Two base URLs because contacts and activities live on different services:
 *   CRM_DOTNET_BASE  → .NET API (port 5100) — contacts: POST/GET /api/contacts
 *   CRM_FASTIFY_BASE → Fastify API (port 3000) — activities: POST/GET /activities
 *
 * Design principles:
 *   • Loose coupling — HTTP only, never a shared DB connection.
 *   • Failure isolation — every call swallows errors. A CRM outage must NEVER
 *     break visitor registration or chat.
 *   • Dedup-by-email — if a contact with the same email already exists, link
 *     rather than duplicate.
 *   • Burst-collapse on chat — groups rapid messages into one activity row to
 *     prevent timeline spam (industry standard pattern).
 */
import { env } from './env.js';

type CrmContactSummary = { id: string; email: string | null; name: string };

function dotnetHeaders() {
  return {
    'Accept':         'application/json',
    'Content-Type':   'application/json',
    'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
    'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
  };
}

function fastifyHeaders() {
  return {
    'Accept':         'application/json',
    'Content-Type':   'application/json',
    'X-Dev-Org-Id':   env.CRM_DEV_ORG_ID,
    'X-Dev-Agent-Id': env.CRM_DEV_AGENT_ID,
  };
}

// ── Contact operations (.NET API) ─────────────────────────────────────────────

export async function findCrmContactByEmail(email: string): Promise<CrmContactSummary | null> {
  const url = new URL('/api/contacts', env.CRM_DOTNET_BASE);
  url.searchParams.set('search', email);
  url.searchParams.set('limit', '20');
  const res = await fetch(url.toString(), { headers: dotnetHeaders() });
  if (!res.ok) {
    throw new Error(`CRM list contacts failed: ${res.status} ${await res.text().catch(() => '')}`);
  }
  const body = await res.json() as { items?: Array<{ id: string; email: string | null; name: string }> };
  const target = email.trim().toLowerCase();
  const match = (body.items || []).find(c => (c.email || '').trim().toLowerCase() === target);
  return match ?? null;
}

async function createCrmContact(args: {
  name:   string;
  email:  string;
  phone?: string | null;
}): Promise<{ id: string }> {
  const res = await fetch(new URL('/api/contacts', env.CRM_DOTNET_BASE).toString(), {
    method: 'POST',
    headers: dotnetHeaders(),
    body: JSON.stringify({
      displayAs:  'person',
      name:       args.name,
      email:      args.email,
      phone1:     args.phone ?? null,
      phone1Type: args.phone ? 'mobile' : null,
      status:     'New',
    }),
  });
  if (!res.ok) {
    throw new Error(`CRM create contact failed: ${res.status} ${await res.text().catch(() => '')}`);
  }
  return await res.json() as { id: string };
}

// ── Activity operations (Fastify API) ─────────────────────────────────────────

export async function logCrmWebActivity(args: {
  contactId: string;
  subtype:   string;
  subject?:  string | null;
}): Promise<void> {
  const today = new Date();
  try {
    const res = await fetch(new URL('/activities', env.CRM_FASTIFY_BASE).toString(), {
      method: 'POST',
      headers: fastifyHeaders(),
      body: JSON.stringify({
        contactId: args.contactId,
        type:      'Web',
        subtype:   args.subtype,
        status:    'completed',
        d:         today.toISOString().slice(0, 10),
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

// Burst-collapse chat activities: groups rapid messages in a 30-minute window
// into a single activity row to avoid drowning the contact timeline.
const BURST_WINDOW_MS = 30 * 60 * 1000;

function chatThreadKey(listingId: string | null): string {
  return 'chat-thread:' + (listingId || 'direct');
}

function previewBody(body: string, max = 200): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat;
}

type ChatActivityRow = { id: string; dt: string | null; d: string; invitees: unknown };

async function findRecentChatActivity(args: {
  contactId:  string;
  externalId: string;
  direction:  'inbound' | 'outbound';
}): Promise<ChatActivityRow | null> {
  const url = new URL('/activities', env.CRM_FASTIFY_BASE);
  url.searchParams.set('contactId',  args.contactId);
  url.searchParams.set('type',       'Chat');
  url.searchParams.set('externalId', args.externalId);
  url.searchParams.set('direction',  args.direction);
  url.searchParams.set('limit',      '1');
  const res = await fetch(url.toString(), { headers: fastifyHeaders() });
  if (!res.ok) {
    throw new Error(`CRM list activities failed: ${res.status} ${await res.text().catch(() => '')}`);
  }
  const body = await res.json() as { data?: ChatActivityRow[] };
  const row = (body.data || [])[0];
  if (!row) return null;
  const rowMs = row.dt ? new Date(row.dt).getTime() : new Date(row.d).getTime();
  if (Date.now() - rowMs > BURST_WINDOW_MS) return null;
  return row;
}

export async function logCrmChatActivity(args: {
  visitorEmail: string;
  listingId:    string | null;
  direction:    'inbound' | 'outbound';
  body:         string;
  messageId:    string;
  occurredAt:   string;
}): Promise<void> {
  const externalId  = chatThreadKey(args.listingId);
  const isoDate     = args.occurredAt.slice(0, 10);
  const preview     = previewBody(args.body);
  const threadLabel = args.listingId ? args.listingId.slice(0, 40) : 'Direct message';

  try {
    const crmContact = await findCrmContactByEmail(args.visitorEmail);
    if (!crmContact) {
      console.warn('[crm-bridge] logCrmChatActivity: no CRM contact for', args.visitorEmail);
      return;
    }
    const contactId = crmContact.id;
    const existing  = await findRecentChatActivity({ contactId, externalId, direction: args.direction });

    if (existing) {
      const prevMeta  = (existing.invitees && typeof existing.invitees === 'object')
        ? existing.invitees as { count?: number } : {};
      const nextCount = (prevMeta.count || 1) + 1;
      const res = await fetch(new URL(`/activities/${existing.id}`, env.CRM_FASTIFY_BASE).toString(), {
        method: 'PATCH',
        headers: fastifyHeaders(),
        body: JSON.stringify({
          d: isoDate, dt: args.occurredAt, subject: preview, message: args.body,
          invitees: [{ email: 'chat@meta.local', name: String(nextCount), source: args.messageId }],
        }),
      });
      if (!res.ok) throw new Error(`CRM patch chat activity: ${res.status}`);
      return;
    }

    const res = await fetch(new URL('/activities', env.CRM_FASTIFY_BASE).toString(), {
      method: 'POST',
      headers: fastifyHeaders(),
      body: JSON.stringify({
        contactId, type: 'Chat', subtype: threadLabel, status: 'completed',
        d: isoDate, dt: args.occurredAt, subject: preview, message: args.body,
        source: 'portfolio', direction: args.direction, externalId,
        invitees: [{ email: 'chat@meta.local', name: '1', source: args.messageId }],
      }),
    });
    if (!res.ok) throw new Error(`CRM create chat activity: ${res.status}`);
  } catch (err) {
    console.warn('[crm-bridge] logCrmChatActivity failed:', err instanceof Error ? err.message : err);
  }
}

// ── Lead inquiry (unqualified form-fill → CRM leads row) ─────────────────────

export async function createCrmLeadInquiry(args: {
  name:     string;
  email:    string;
  phone?:   string | null;
  message?: string | null;
  source:   string;
  listing?: string | null;
}): Promise<{ id: string }> {
  const res = await fetch(new URL('/api/leads', env.CRM_DOTNET_BASE).toString(), {
    method: 'POST',
    headers: dotnetHeaders(),
    body: JSON.stringify({
      name: args.name, email: args.email, phone: args.phone ?? null,
      source: args.source, message: args.message ?? null, listing: args.listing ?? null,
      status: 'new',
    }),
  });
  if (!res.ok) {
    throw new Error(`CRM create lead failed: ${res.status} ${await res.text().catch(() => '')}`);
  }
  return await res.json() as { id: string };
}

// ── Main entry point: ensure visitor has a CRM contact ───────────────────────
// Idempotent: dedup-by-email, creates if missing. Always logs a Web/Registered
// activity so the agent's timeline shows the re-engagement.
// Returns { contactId, created } or null on CRM failure.

export async function ensureCrmContactForVisitor(args: {
  name:            string | null;
  email:           string;
  phone:           string | null;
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
        name:  args.name?.trim() || args.email,
        email: args.email,
        phone: args.phone,
      });
      contactId = newContact.id;
      created = true;
    }
    await logCrmWebActivity({
      contactId,
      subtype: 'Registered',
      subject: args.siteDisplayName
        ? `Registered on ${args.siteDisplayName}`
        : 'Registered on Affinity website',
    });
    return { contactId, created };
  } catch (err) {
    console.warn('[crm-bridge] ensureCrmContactForVisitor failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

// ── Agent profile (for chat drawer display) ───────────────────────────────────

export async function fetchCrmAgent(id: string): Promise<{
  id: string; name: string; email: string | null; initials: string | null;
} | null> {
  try {
    const res = await fetch(
      new URL('/api/agents/' + encodeURIComponent(id), env.CRM_DOTNET_BASE).toString(),
      { headers: dotnetHeaders() },
    );
    if (!res.ok) return null;
    const body = await res.json() as { id?: string; name?: string; email?: string | null; initials?: string | null };
    if (!body?.id) return null;
    return { id: body.id, name: body.name || '', email: body.email ?? null, initials: body.initials ?? null };
  } catch (err) {
    console.warn('[crm-bridge] fetchCrmAgent failed:', err instanceof Error ? err.message : err);
    return null;
  }
}
