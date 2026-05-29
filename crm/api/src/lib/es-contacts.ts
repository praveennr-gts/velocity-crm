/**
 * ElasticSearch contacts integration.
 *
 * Mirrors the legacy NEST-based pattern:
 *   - Reads come from ES (749K+ existing contacts + new ones indexed on create)
 *   - Writes dual-post to Postgres (primary) + ES (fire-and-forget)
 *   - Legacy contacts have integer _id; Velocity-created contacts use UUID as _id
 *
 * All ES operations use the Node 20 built-in `fetch` — no npm dependency needed.
 */
import { env } from './env.js';
import { db, schema } from '../db/client.js';
import { eq } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';

// ── Status maps (from legacy usp_Configuration_GetContactStatuses) ─────────
export const ES_STATUS_TO_VELOCITY: Record<string, string> = {
  'new-10':      'New',
  'engaged-20':  'Engaged',
  'hot-30':      'Hot',
  'warm-40':     'Warm',
  'cold-50':     'Cold',
  'closed-60':   'Closed',
};

export const VELOCITY_TO_ES_STATUS: Record<string, string> = {
  'New':      'new-10',
  'Engaged':  'engaged-20',
  'Hot':      'hot-30',
  'Warm':     'warm-40',
  'Cold':     'cold-50',
  'Closed':   'closed-60',
};

// ── ES document interface (matches legacy ContactESInfo) ───────────────────
export interface ContactESDoc {
  id?: number | string;
  idLead?: number;
  idAgent?: string;
  idParentContact?: number | null;
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  agentName?: string | null;
  contactStatus?: string | null;
  types?: string[];
  tags?: string[];
  title?: string | null;
  website?: string | null;
  emails?: Array<{ email: string; isPrimary?: boolean; isVerified?: boolean }>;
  phones?: Array<{ phone: string; type?: string; isPrimary?: boolean; isVerified?: boolean }>;
  addresses?: Array<{
    address1?: string; address2?: string;
    city?: string; state?: string; zip?: string; country?: string;
  }>;
  date?: {
    dateCreated?: string;
    dateModified?: string;
    lastActive?: string | null;
    birthday?: string | null;
  };
  lead?: {
    type?: string | null;
    flag?: string | null;
  };
  notes?: Array<{ note?: string; dateCreated?: string; idAppUserCreator?: number | null }>;
  unengaged?: boolean;
  source?: string | null;
}

// ── Velocity contact shape (what the API returns) ──────────────────────────
export interface VelocityContact {
  id: string;
  orgId: string | null;
  agentId: string | null;
  name: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone1: string | null;
  phone1Type: string | null;
  phone2: string | null;
  phone2Type: string | null;
  status: string;
  source: string | null;
  score: number;
  notes: string | null;
  addedDate: string | null;
  lastContact: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  country: string | null;
  company: string | null;
  title: string | null;
  birthday: string | null;
  types: string[];
  tagLabels: string[];
  groupLabels: string[];
  emails?: Array<{ email: string; isPrimary?: boolean }>;
  phones?: Array<{ phone: string; type?: string; isPrimary?: boolean }>;
  addresses?: Array<{ address1?: string; city?: string; state?: string; zip?: string; country?: string }>;
  createdAt?: string | null;
  updatedAt?: string | null;
  deletedAt?: string | null;
}

// ── Helpers ────────────────────────────────────────────────────────────────
export function isUUID(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/** Resolve agent's legacy idAgent string from Velocity UUID. */
export async function getAgentExternalId(agentId: string): Promise<string | null> {
  const rows = await db.select({ externalId: schema.agents.externalId })
    .from(schema.agents)
    .where(eq(schema.agents.id, agentId))
    .limit(1);
  return rows[0]?.externalId ?? null;
}

/** Map an ES document → Velocity contact shape. */
export function esDocToContact(
  doc: ContactESDoc,
  esId: string,
  orgId: string,
  agentId: string,
): VelocityContact {
  const primaryEmail = doc.emails?.find(e => e.isPrimary) ?? doc.emails?.[0];
  const primaryPhone = doc.phones?.find(p => p.isPrimary) ?? doc.phones?.[0];
  const secondPhone  = doc.phones?.find(p => !p.isPrimary && p !== primaryPhone);
  const primaryAddr  = doc.addresses?.[0];

  const velocityStatus = doc.contactStatus
    ? (ES_STATUS_TO_VELOCITY[doc.contactStatus] ?? doc.contactStatus)
    : 'New';

  const fullName = doc.fullName
    ?? [doc.firstName, doc.lastName].filter(Boolean).join(' ')
    ?? '';

  return {
    id:          esId,
    orgId,
    agentId,
    name:        fullName || 'Unknown',
    firstName:   doc.firstName ?? null,
    lastName:    doc.lastName  ?? null,
    email:       primaryEmail?.email ?? null,
    phone1:      primaryPhone?.phone ?? null,
    phone1Type:  primaryPhone?.type  ?? null,
    phone2:      secondPhone?.phone  ?? null,
    phone2Type:  secondPhone?.type   ?? null,
    status:      velocityStatus,
    source:      doc.source ?? null,
    score:       50,
    notes:       null,
    addedDate:   doc.date?.dateCreated
                   ? doc.date.dateCreated.substring(0, 10)
                   : null,
    lastContact: doc.date?.lastActive
                   ? doc.date.lastActive.substring(0, 10)
                   : null,
    address:     primaryAddr?.address1 ?? null,
    city:        primaryAddr?.city     ?? null,
    state:       primaryAddr?.state    ?? null,
    zip:         primaryAddr?.zip      ?? null,
    country:     primaryAddr?.country  ?? null,
    company:     null,
    title:       doc.title  ?? null,
    birthday:    doc.date?.birthday
                   ? doc.date.birthday.substring(0, 10)
                   : null,
    types:       Array.isArray(doc.types) ? doc.types : [],
    tagLabels:   Array.isArray(doc.tags)  ? doc.tags  : [],
    groupLabels: [],
    emails:      doc.emails  ?? [],
    phones:      doc.phones  ?? [],
    addresses:   doc.addresses ?? [],
    createdAt:   doc.date?.dateCreated ?? null,
    updatedAt:   doc.date?.dateModified ?? null,
    deletedAt:   null,
  };
}

/** Build an ES doc from a Velocity create/update body. */
export function velocityBodyToESDoc(
  body: Partial<{
    name: string; firstName?: string | null; lastName?: string | null;
    email?: string | null; phone1?: string | null; phone1Type?: string | null;
    phone2?: string | null; phone2Type?: string | null;
    status?: string; title?: string | null; birthday?: string | null;
    address?: string | null; city?: string | null; state?: string | null;
    zip?: string | null; country?: string | null;
    types?: string[]; tagLabels?: string[];
    source?: string | null;
  }>,
  agentExternalId: string,
  existingDoc?: Partial<ContactESDoc>,
): ContactESDoc {
  const emails: ContactESDoc['emails'] = [];
  if (body.email) emails.push({ email: body.email, isPrimary: true, isVerified: false });

  const phones: ContactESDoc['phones'] = [];
  if (body.phone1) phones.push({ phone: body.phone1, type: body.phone1Type ?? undefined, isPrimary: true });
  if (body.phone2) phones.push({ phone: body.phone2, type: body.phone2Type ?? undefined, isPrimary: false });

  const addresses: ContactESDoc['addresses'] = [];
  if (body.address || body.city || body.state || body.zip) {
    addresses.push({
      address1: body.address ?? undefined,
      city:     body.city    ?? undefined,
      state:    body.state   ?? undefined,
      zip:      body.zip     ?? undefined,
      country:  body.country ?? undefined,
    });
  }

  // Split name into first/last when explicit fields not provided
  let firstName = body.firstName ?? existingDoc?.firstName ?? null;
  let lastName  = body.lastName  ?? existingDoc?.lastName  ?? null;
  if (!firstName && !lastName && body.name) {
    const parts = body.name.trim().split(/\s+/);
    firstName = parts[0] ?? null;
    lastName  = parts.slice(1).join(' ') || null;
  }

  // '' means "clear status" (frontend 'None' sentinel); undefined means "not in body, don't touch".
  const esStatus = body.status === undefined
    ? undefined
    : body.status === ''
      ? null
      : (VELOCITY_TO_ES_STATUS[body.status] ?? body.status);

  const doc: ContactESDoc = {
    idAgent:       agentExternalId,
    firstName,
    lastName,
    fullName:      body.name ?? [firstName, lastName].filter(Boolean).join(' ') ?? null,
    // Only include title when explicitly provided — omit rather than null so
    // a status-only PATCH doesn't silently clear the existing title in ES.
    ...(body.title !== undefined ? { title: body.title } : existingDoc?.title !== undefined ? { title: existingDoc.title } : {}),
    contactStatus: esStatus,
    types:         body.types    ?? existingDoc?.types   ?? [],
    tags:          body.tagLabels ?? existingDoc?.tags    ?? [],
  };

  if (emails.length)    doc.emails    = emails;
  if (phones.length)    doc.phones    = phones;
  if (addresses.length) doc.addresses = addresses;

  const now = new Date().toISOString();
  doc.date = {
    ...(existingDoc?.date ?? {}),
    dateCreated:  existingDoc?.date?.dateCreated ?? now,
    dateModified: now,
    birthday: body.birthday ?? existingDoc?.date?.birthday ?? null,
  };

  if (body.source !== undefined) doc.source = body.source ?? undefined;

  return doc;
}

// ── ES HTTP client ─────────────────────────────────────────────────────────
interface ESResponse<T = unknown> {
  ok: boolean;
  status: number;
  body: T;
}

async function esRequest<T = unknown>(
  method: string,
  path: string,
  payload?: unknown,
  log?: FastifyBaseLogger,
): Promise<ESResponse<T>> {
  const url = `${env.ES_URL}${path}`;
  const opts: RequestInit = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (payload !== undefined) opts.body = JSON.stringify(payload);

  try {
    const res = await fetch(url, opts);
    const body = await res.json() as T;
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    log?.error({ err, url, method }, 'ES request failed');
    throw err;
  }
}

export async function esSearch(
  query: Record<string, unknown>,
  log?: FastifyBaseLogger,
): Promise<{ hits: Array<{ _id: string; _source: ContactESDoc }>; total: number }> {
  const res = await esRequest<{
    hits: {
      total: { value: number } | number;
      hits: Array<{ _id: string; _source: ContactESDoc }>;
    };
  }>('POST', `/${env.ES_CONTACTS_INDEX}/_search`, query, log);

  if (!res.ok) {
    log?.error({ status: res.status, body: res.body }, 'ES search error');
    return { hits: [], total: 0 };
  }

  const total = typeof res.body.hits.total === 'number'
    ? res.body.hits.total
    : res.body.hits.total.value;

  return { hits: res.body.hits.hits, total };
}

export async function esGet(
  id: string,
  log?: FastifyBaseLogger,
): Promise<ContactESDoc | null> {
  const res = await esRequest<{ found: boolean; _source: ContactESDoc }>(
    'GET', `/${env.ES_CONTACTS_INDEX}/_doc/${encodeURIComponent(id)}`, undefined, log,
  );
  if (!res.ok || !res.body.found) return null;
  return res.body._source;
}

export async function esIndex(
  id: string,
  doc: ContactESDoc,
  log?: FastifyBaseLogger,
): Promise<void> {
  const res = await esRequest(
    'PUT', `/${env.ES_CONTACTS_INDEX}/_doc/${encodeURIComponent(id)}`, doc, log,
  );
  if (!res.ok) log?.error({ status: res.status, body: res.body, id }, 'ES index failed');
}

export async function esPartialUpdate(
  id: string,
  partial: Partial<ContactESDoc>,
  log?: FastifyBaseLogger,
): Promise<void> {
  // ?refresh=wait_for forces ES to refresh the shard before returning so the
  // next _search sees the update immediately (avoids stale-read after PATCH).
  const res = await esRequest(
    'POST', `/${env.ES_CONTACTS_INDEX}/_update/${encodeURIComponent(id)}?refresh=wait_for`,
    { doc: partial, doc_as_upsert: false },
    log,
  );
  if (!res.ok) log?.error({ status: res.status, body: res.body, id }, 'ES partial update failed');
}

export async function esDelete(
  id: string,
  log?: FastifyBaseLogger,
): Promise<void> {
  const res = await esRequest(
    'DELETE', `/${env.ES_CONTACTS_INDEX}/_doc/${encodeURIComponent(id)}`, undefined, log,
  );
  if (!res.ok && res.status !== 404) {
    log?.error({ status: res.status, body: res.body, id }, 'ES delete failed');
  }
}

// ── Query builder ──────────────────────────────────────────────────────────
export interface ContactSearchParams {
  agentExternalId: string | null;
  agentId:         string;   // Velocity UUID — fallback when externalId is null
  status?:         string;
  search?:         string;
  from:            number;
  size:            number;
  orderBy?:        string;
  ascending?:      boolean;
}

export function buildContactESQuery(p: ContactSearchParams): Record<string, unknown> {
  // Agent filter: must match either legacy idAgent or Velocity UUID as idAgent
  const agentValues = p.agentExternalId
    ? [p.agentExternalId, p.agentId]
    : [p.agentId];

  const must: unknown[] = [
    { terms: { idAgent: agentValues } },
  ];

  if (p.status) {
    const esStatus = VELOCITY_TO_ES_STATUS[p.status] ?? p.status;
    must.push({ term: { contactStatus: esStatus } });
  }

  const should: unknown[] = [];
  let minimumShouldMatch: number | undefined;

  if (p.search?.trim()) {
    const term = p.search.trim();
    should.push(
      { match_phrase_prefix: { fullName:  { query: term } } },
      { match_phrase_prefix: { firstName: { query: term } } },
      { match_phrase_prefix: { lastName:  { query: term } } },
      {
        nested: {
          path: 'emails',
          query: { wildcard: { 'emails.email': { value: `*${term}*`, case_insensitive: true } } },
        },
      },
      {
        nested: {
          path: 'phones',
          query: { wildcard: { 'phones.phone': { value: `*${term}*` } } },
        },
      },
    );
    minimumShouldMatch = 1;
  }

  const query: Record<string, unknown> = {
    bool: {
      must,
      ...(should.length ? { should, minimum_should_match: minimumShouldMatch } : {}),
    },
  };

  // Sort — unmapped_type prevents ES from throwing when the sub-field doesn't
  // exist in the legacy index mapping (ES 7.x dynamic mappings usually create
  // .keyword sub-fields, but it's not guaranteed on older index versions).
  let sort: unknown[];
  const ob = p.orderBy ?? 'name';
  const dir = p.ascending ? 'asc' : 'desc';
  if (ob === 'name' || ob === 'fullName') {
    sort = [{ 'fullName.keyword': { order: dir, missing: '_last', unmapped_type: 'keyword' } }, '_score'];
  } else if (ob === 'lastContact' || ob === 'last_contact' || ob === 'lastActive') {
    sort = [{ 'date.lastActive': { order: dir, missing: '_last', unmapped_type: 'date' } }, '_score'];
  } else if (ob === 'createdAt' || ob === 'created_at' || ob === 'dateCreated') {
    sort = [{ 'date.dateCreated': { order: dir, missing: '_last', unmapped_type: 'date' } }, '_score'];
  } else {
    sort = [{ 'fullName.keyword': { order: 'asc', missing: '_last', unmapped_type: 'keyword' } }, '_score'];
  }

  return {
    query,
    sort,
    from:    p.from,
    size:    p.size,
    _source: true,
  };
}

// ── Aggregation helpers ────────────────────────────────────────────────────

/** Collect unique values of a keyword field for this agent via terms aggregation. */
export async function esAggTerms(
  agentExternalId: string | null,
  agentId: string,
  field: string,
  size = 1000,
  log?: FastifyBaseLogger,
): Promise<string[]> {
  const agentValues = agentExternalId ? [agentExternalId, agentId] : [agentId];
  const res = await esRequest<{
    aggregations?: {
      values?: { buckets: Array<{ key: string; doc_count: number }> };
    };
  }>('POST', `/${env.ES_CONTACTS_INDEX}/_search`, {
    query: { bool: { must: [{ terms: { idAgent: agentValues } }] } },
    aggs: { values: { terms: { field, size } } },
    size: 0,
  }, log);

  if (!res.ok) {
    log?.error({ status: res.status, body: res.body }, 'ES agg terms failed');
    return [];
  }
  return (res.body.aggregations?.values?.buckets ?? []).map(b => b.key);
}
