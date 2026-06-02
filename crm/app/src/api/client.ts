// ─────────────────────────────────────────────────────────────────────
// API client — the SEAM agreed in the migration brief.
// Components keep calling the same methods (vApi/vSocialApi/vPortfolioApi/
// vListingsApi) as the original codebase. This module re-implements
// those methods against Jeya's deployed backend, attaching Bearer auth
// from the auth store. 401 → clear auth + redirect to /login.
//
// Field-name mappers (contactFromApi/toApi, activityFromApi/toApi,
// leadFromApi/toApi, personFromApi/toApi) PRESERVE the legacy frontend
// field names the components already use (created→addedDate,
// tags→tagLabels, groups→groupLabels, etc.) — these come from the
// original js/api-client.js and the backend brief's mapping table.
// ─────────────────────────────────────────────────────────────────────

import { getToken, getUser, useAuth } from '../store/auth';

// Dev-mode auth: the backend (crm/api) currently runs without
// JWT_JWKS_URL configured, so it expects X-Dev-Org-Id / X-Dev-Agent-Id
// headers instead of a Bearer token.
//
// SECURITY: dev headers are ONLY attached when import.meta.env.DEV is
// true (Vite's standard dev-mode flag). In production builds (`vite
// build`), DEV is false and these headers are stripped from every
// request — the backend's production JWT verifier rejects the dev
// header path with jwtConfigured=true anyway, but defense-in-depth
// means we don't even send them.
//
// The Bearer token is still attached when present so production
// (which DOES validate JWTs) works without code changes.
const SEED_ORG_ID   = '00000000-0000-0000-0000-000000000001';
const SEED_AGENT_ID = '00000000-0000-0000-0000-000000000002';
const IS_DEV = typeof import.meta !== 'undefined' && Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);

// nginx injects this into the HTML in production; default "/api" for dev.
declare global {
  interface Window {
    VELOCITY_API_BASE?: string;
    VELOCITY_PORTFOLIO_API_BASE?: string;
  }
}

const CRM_BASE = () => window.VELOCITY_API_BASE ?? '/api';
const PORTFOLIO_BASE = () => window.VELOCITY_PORTFOLIO_API_BASE ?? '/portfolio-api';

// ── Core fetch — adds Bearer + dev headers, parses JSON, handles 401 ───
async function crmFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const token = getToken();
  const user  = getUser();
  const orgId   = user?.orgId || SEED_ORG_ID;
  const agentId = user?.id    || SEED_AGENT_ID;
  // Dev headers ONLY in dev builds — see SECURITY note above.
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (IS_DEV) {
    headers['X-Dev-Org-Id'] = orgId;
    headers['X-Dev-Agent-Id'] = agentId;
  }
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (init.headers) Object.assign(headers, init.headers as Record<string, string>);
  const res = await fetch(CRM_BASE() + path, { ...init, headers });
  if (res.status === 401) {
    useAuth.getState().logout();
    if (typeof window !== 'undefined') window.location.href = '/login';
    throw new Error('Unauthorized');
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const body = await res.json() as { message?: string }; if (body?.message) msg = body.message; } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

async function portfolioFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const user = useAuth.getState().user;
  if (!user) throw new Error('Portfolio API requires an authenticated user');
  const res = await fetch(PORTFOLIO_BASE() + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Portfolio-Auth-Type': 'agent',
      'X-Portfolio-Agent-Id': user.id,
      ...(init.headers || {}),
    },
  });
  if (!res.ok) throw new Error(`Portfolio HTTP ${res.status}`);
  if (res.status === 204) return null;
  return res.json();
}

// ── Field-name mappers ─────────────────────────────────────────────────
// The frontend uses the in-memory shape from crm/js/data.js (cid, t, sub,
// m, l, types, tags…). The deployed backend uses its own canonical shape
// (contactId, type, subtype, message, location, tagLabels…). These mappers
// translate API → frontend so components stay portable. Same logic as
// crm/js/api-client.js's contactFromApi / activityFromApi / leadFromApi.
//
// All three accept and return `unknown` because the wire types aren't
// statically known; the consumer casts to the local interface (ContactRow,
// ActivityRow, Lead) after the mapping.
interface ApiContact { displayAs?: string; addedDate?: string; tagLabels?: string[]; groupLabels?: string[]; [k: string]: unknown }
function contactFromApi(c: ApiContact | null): unknown {
  if (!c) return c;
  return {
    ...c,
    created:   c.addedDate || (c as { created?: string }).created || '',
    tags:      c.tagLabels || (c as { tags?: string[] }).tags || [],
    groups:    c.groupLabels || (c as { groups?: string[] }).groups || [],
    displayAs: c.displayAs === 'company' ? 'company' : 'individual',
  };
}

interface ApiActivity { contactId?: string; type?: string; subtype?: string; message?: string; location?: string; durationMinutes?: number | null; externalId?: string; source?: string; [k: string]: unknown }
function activityFromApi(a: ApiActivity | null): unknown {
  if (!a) return a;
  return {
    ...a,
    cid: a.contactId || (a as { cid?: string }).cid || '',
    t:   a.type    || (a as { t?: string }).t   || '',
    sub: a.subtype || (a as { sub?: string }).sub || '',
    m:   a.message || (a as { m?: string }).m   || '',
    l:   a.location || (a as { l?: string }).l || '',
    // `n` is the in-memory "actor name". DB doesn't store it — leave
    // empty so the frontend falls back to a default avatar.
    n: (a as { n?: string }).n || '',
    duration:
      a.durationMinutes != null
        ? a.durationMinutes
        : (a as { duration?: number | null }).duration ?? null,
  };
}

interface ApiLead { receivedAt?: string; [k: string]: unknown }
function leadFromApi(l: ApiLead | null): unknown {
  if (!l) return l;
  return {
    ...l,
    // Frontend's `date` is YYYY-MM-DD; backend's `receivedAt` is full ISO.
    date: l.receivedAt ? String(l.receivedAt).slice(0, 10) : ((l as { date?: string }).date || ''),
  };
}

// Unwrap `{data: [...]}` (the Fastify backend's list-response shape).
// Tolerates the brief's older `{items: [...]}` shape too for forward compat.
function unwrapList(res: unknown): unknown[] {
  if (Array.isArray(res)) return res;
  const r = res as { data?: unknown[]; items?: unknown[] };
  return r?.data || r?.items || [];
}

// ── Frontend → backend mappers (the inverse of *FromApi) ───────────────
// Drop any field the backend doesn't accept, translate display
// language back to the canonical schema names, and coerce empty
// strings to null where the Zod validators require it (email,
// dates, regex-validated fields). Same coercion list as
// crm/js/api-client.js's nullifyEmpty().
const CONTACT_NULLABLE_FIELDS = ['email', 'phone1', 'phone2', 'addedDate', 'lastContact', 'birthday'];
function nullifyEmpty(o: Record<string, unknown>, fields: string[]) {
  for (const f of fields) if (o[f] === '') o[f] = null;
  return o;
}

export type ContactToApiInput = Partial<{
  id: string;
  name: string;
  displayAs: string;
  status: string;
  source: string | null;
  types: string[];
  tags: string[];
  groups: string[];
  email: string | null;
  phone1: string | null;
  phone1Type: string;
  phone2: string | null;
  phone2Type: string;
  company: string;
  title: string;
  birthday: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  country: string;
}>;
function contactToApi(c: ContactToApiInput): Record<string, unknown> {
  // Frontend uses 'individual' / 'company'; backend enum is 'person' / 'company'.
  // Map and drop legacy fields that aren't part of the API schema.
  const o: Record<string, unknown> = { ...c };
  if (o.displayAs === 'individual') o.displayAs = 'person';
  // tags / groups → tagLabels / groupLabels
  if ('tags' in o)   { o.tagLabels   = o.tags;   delete o.tags; }
  if ('groups' in o) { o.groupLabels = o.groups; delete o.groups; }
  // Drop frontend-only fields the API doesn't accept.
  delete o.created;
  delete o.people;
  delete o.id;       // create: server mints / backend rejects extra; update: id is in URL
  delete o.orgId; delete o.agentId;
  delete o.createdAt; delete o.updatedAt; delete o.deletedAt;
  return nullifyEmpty(o, CONTACT_NULLABLE_FIELDS);
}

export type ActivityToApiInput = Partial<{
  id: string;
  cid: string;
  contactId: string;
  t: string;
  type: string;
  sub: string;
  subtype: string;
  m: string;
  message: string;
  l: string;
  location: string;
  duration: number | null;
  durationMinutes: number | null;
  d: string;
  dt: string;
  status: string;
  subject: string;
  n: string;
  personId: string | null;
}>;
function activityToApi(a: ActivityToApiInput): Record<string, unknown> {
  const o: Record<string, unknown> = { ...a };
  // Inverse of activityFromApi.
  if ('cid' in o) { o.contactId = o.cid; delete o.cid; }
  if ('t' in o)   { o.type      = o.t;   delete o.t; }
  if ('sub' in o) { o.subtype   = o.sub; delete o.sub; }
  if ('m' in o)   { o.message   = o.m;   delete o.m; }
  if ('l' in o)   { o.location  = o.l;   delete o.l; }
  if ('duration' in o) { o.durationMinutes = o.duration; delete o.duration; }
  // Frontend-only fields.
  delete o.n;
  delete o.id;
  delete o.orgId; delete o.agentId;
  delete o.createdAt; delete o.updatedAt; delete o.deletedAt;
  // Empty-string coercion for date fields.
  if (o.d === '') o.d = null;
  if (o.dt === '') o.dt = null;
  return o;
}

// ── vApi — CRM data surface (contacts/leads/activities/tasks/deals/etc.) ──
// Same method names the original components call (see crm/js/api-client.js).
// Each method unwraps `{data: [...]}` and maps backend → frontend shape.
export const vApi = {
  // Identity — legacy components (notably the social-marketing port)
  // call window.vApi.getActiveAgent() to fetch the current agent's
  // org/id so they can populate OAuth start URLs and watermark posts.
  // The new app keeps the same shape so the legacy code finds it.
  getActiveAgent: () => {
    const u = getUser();
    if (!u) return null;
    return { id: u.id, orgId: u.orgId, name: u.name, email: u.email };
  },

  // Auth
  login: (email: string, password: string) =>
    crmFetch('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }) as Promise<{
      token: string; user: import('../store/auth').AuthUser;
    }>,

  // Reset demo data — wipes the agent's data and rebuilds from canonical
  // seed (server dispatches on agent type, see api/src/routes/admin.ts).
  // Returns { mode: 'reseed' | 'reclone', counts: {contacts, activities,
  // leads, people?} }. Same endpoint port 8000 calls.
  resetDemo: () =>
    crmFetch('/admin/reset-demo', { method: 'POST', body: '{}' }) as Promise<{
      mode: 'reseed' | 'reclone';
      counts: { contacts: number; activities: number; leads: number; people?: number };
    }>,

  // Contacts list — returns { items, total } so existing callers don't
  // need to change. Internally we unwrap the backend's {data, total} and
  // map each row through contactFromApi.
  getContacts: async (params: { from?: number; to?: number; search?: string; status?: string } = {}) => {
    // Backend serves people sub-records on a SEPARATE /people endpoint —
    // /contacts intentionally doesn't join them (see crm/js/api-client.js
    // comment "sub-people handled via separate endpoint" — the original
    // takes the same approach). To get the multi-person contact ("group")
    // shape the UI needs, fetch both in parallel and stitch them in here.
    const qs = new URLSearchParams();
    if (params.from !== undefined) qs.set('from', String(params.from));
    if (params.to !== undefined)   qs.set('to',   String(params.to));
    if (params.search)             qs.set('search', params.search);
    if (params.status)             qs.set('status', params.status);
    const [rawContacts, rawPeople] = await Promise.all([
      crmFetch(`/contacts${qs.toString() ? '?' + qs.toString() : ''}`),
      crmFetch('/people').catch(() => ({ data: [] })),   // tolerate older API w/o /people
    ]);
    const contactsArr = unwrapList(rawContacts);
    const peopleArr   = unwrapList(rawPeople);
    // Index people by contactId (camelCase from the API), then attach each
    // contact's people array sorted by sort_order so the Primary lands
    // first. A contact with .people.length > 1 is a multi-person "group".
    const peopleByContact: Record<string, Array<Record<string, unknown>>> = {};
    for (const p of peopleArr) {
      const cid = (p as { contactId?: string }).contactId;
      if (!cid) continue;
      (peopleByContact[cid] ||= []).push(p as Record<string, unknown>);
    }
    for (const cid of Object.keys(peopleByContact)) {
      peopleByContact[cid].sort((a, b) => Number((a as { sortOrder?: number }).sortOrder ?? 0) - Number((b as { sortOrder?: number }).sortOrder ?? 0));
    }
    return {
      items: contactsArr.map((c) => {
        const mapped = contactFromApi(c as ApiContact) as Record<string, unknown> & { id: string };
        const subPeople = peopleByContact[mapped.id];
        if (subPeople && subPeople.length > 0) mapped.people = subPeople;
        return mapped;
      }),
      total: (rawContacts as { total?: number })?.total ?? contactsArr.length,
    };
  },

  // Activities — same {data: [...]} unwrap + per-row mapping.
  getActivities: async (params: { contactId?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.contactId) qs.set('contactId', params.contactId);
    if (params.limit)     qs.set('limit', String(params.limit));
    const raw = await crmFetch(`/activities${qs.toString() ? '?' + qs.toString() : ''}`);
    return { data: unwrapList(raw).map((a) => activityFromApi(a as ApiActivity)) };
  },

  getLeads: async (params: { from?: number; to?: number; search?: string; workflowStatus?: string } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined) qs.set(k, String(v)); });
    const raw = await crmFetch(`/leads${qs.toString() ? '?' + qs.toString() : ''}`);
    const arr = unwrapList(raw);
    return {
      items: arr.map((l) => leadFromApi(l as ApiLead)),
      total: (raw as { total?: number })?.total ?? arr.length,
    };
  },

  // Single contact by id — wraps the backend's /contacts/:id route.
  // contactFromApi applied so callers get the in-memory shape.
  getContact: async (id: string) => {
    // Same pattern as getContacts: pull /contacts/:id and /people in
    // parallel, then attach the people array. The Contact Detail page
    // needs c.people to render multi-person groups.
    const [rawContact, rawPeople] = await Promise.all([
      crmFetch(`/contacts/${id}`),
      crmFetch('/people').catch(() => ({ data: [] })),
    ]);
    const mapped = contactFromApi(rawContact as ApiContact) as Record<string, unknown> & { id: string };
    const peopleArr = unwrapList(rawPeople);
    const own = peopleArr.filter((p) => (p as { contactId?: string }).contactId === id);
    own.sort((a, b) => Number((a as { sortOrder?: number }).sortOrder ?? 0) - Number((b as { sortOrder?: number }).sortOrder ?? 0));
    if (own.length > 0) mapped.people = own;
    return mapped;
  },

  // ── People (sub-records of a multi-person contact) ────────────
  // The Move + Delete-Person flows on the Contact Detail page call
  // these. updatePerson is used to move a person to a different
  // contact (set contactId), promote to Primary (set role), or
  // edit fields inline. deletePerson removes a sub-person without
  // touching the parent contact.
  updatePerson: async (id: string, body: Record<string, unknown>) => {
    const raw = await crmFetch(`/people/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) });
    return raw;
  },
  deletePerson: async (id: string) => {
    await crmFetch(`/people/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // ── Mutations ────────────────────────────────────────────────
  // Create / update / delete a contact. Server returns the row;
  // callers use the response to update local caches if needed.
  createContact: async (c: ContactToApiInput) => {
    const body = contactToApi(c);
    const raw = await crmFetch('/contacts', { method: 'POST', body: JSON.stringify(body) });
    return contactFromApi(raw as ApiContact);
  },
  updateContact: async (id: string, patch: ContactToApiInput) => {
    const body = contactToApi(patch);
    const raw = await crmFetch(`/contacts/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    return contactFromApi(raw as ApiContact);
  },
  deleteContact: async (id: string) => {
    await crmFetch(`/contacts/${id}`, { method: 'DELETE' });
  },

  // Create / update / delete an activity. Frontend shape (cid, t,
  // sub, m, l) → backend shape (contactId, type, subtype, message,
  // location) via activityToApi.
  createActivity: async (a: ActivityToApiInput) => {
    const body = activityToApi(a);
    const raw = await crmFetch('/activities', { method: 'POST', body: JSON.stringify(body) });
    return activityFromApi(raw as ApiActivity);
  },
  updateActivity: async (id: string, patch: ActivityToApiInput) => {
    const body = activityToApi(patch);
    const raw = await crmFetch(`/activities/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    return activityFromApi(raw as ApiActivity);
  },
  deleteActivity: async (id: string) => {
    await crmFetch(`/activities/${id}`, { method: 'DELETE' });
  },

  // Lead mutations — used when the agent dismisses / converts a lead.
  deleteLead: async (id: string) => {
    await crmFetch(`/leads/${id}`, { method: 'DELETE' });
  },

  // Reference data
  getContactStatusDefs: () => crmFetch('/contacts/status-defs') as Promise<unknown[]>,
  getContactTypeDefs:   () => crmFetch('/contacts/type-defs')   as Promise<unknown[]>,
  getLeadStatusDefs:    () => crmFetch('/leads/status-defs')    as Promise<unknown[]>,
  getLeadTypeDefs:      () => crmFetch('/leads/type-defs')      as Promise<unknown[]>,
};

// ── vSocialApi ────────────────────────────────────────────────────────
// Backs the Marketing > Social Media page. Wraps /social-posts and
// /social-accounts (the latter ports as the surfaces grow). Returns
// raw rows for now — the social-post schema is large and not yet
// mapped through a fromApi helper.
// Helper: build a querystring from an object (skips undefined / null).
function buildQs(params: Record<string, unknown> | undefined): string {
  if (!params) return '';
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? '?' + s : '';
}

export const vSocialApi = {
  // ── Posts CRUD ────────────────────────────────────────────────────
  listPosts: async (params: { limit?: number; offset?: number; status?: string; listingId?: string } = {}) => {
    const raw = await crmFetch(`/social-posts${buildQs(params as Record<string, unknown>)}`);
    return { items: unwrapList(raw), total: (raw as { total?: number })?.total ?? 0 };
  },
  getPost: (id: string) => crmFetch(`/social-posts/${encodeURIComponent(id)}`),
  createPost: (body: Record<string, unknown>) =>
    crmFetch('/social-posts', { method: 'POST', body: JSON.stringify(body) }),
  updatePost: (id: string, body: Record<string, unknown>) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deletePost: async (id: string) => {
    await crmFetch(`/social-posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // ── Render pipeline ───────────────────────────────────────────────
  renderPost: (id: string, body?: Record<string, unknown>) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/render`, body ? { method: 'POST', body: JSON.stringify(body) } : { method: 'POST' }),
  getRenderProgress: (id: string) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/render-progress`),
  synthesizeVoice: (id: string) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/synthesize-voice`, { method: 'POST' }),

  // ── AI generation (post-bound) ────────────────────────────────────
  generateCaption: (id: string, params?: Record<string, unknown>) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/generate-caption${buildQs(params)}`, { method: 'POST' }),
  generateNarration: (id: string, params?: Record<string, unknown>) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/generate-narration${buildQs(params)}`, { method: 'POST' }),

  // ── AI generation (stateless — no post id needed) ─────────────────
  // Composer hits these on AI Generate so the agent can preview output
  // before committing to a saved post.
  generateCaptionStateless: (body: Record<string, unknown>) =>
    crmFetch('/social-marketing/generate-caption', { method: 'POST', body: JSON.stringify(body) }),
  generateNarrationStateless: (body: Record<string, unknown>) =>
    crmFetch('/social-marketing/generate-narration', { method: 'POST', body: JSON.stringify(body) }),
  synthesizeVoiceStateless: (body: Record<string, unknown>) =>
    crmFetch('/social-marketing/synthesize-voice', { method: 'POST', body: JSON.stringify(body) }),
  lintCopy: (body: Record<string, unknown>) =>
    crmFetch('/social-marketing/lint-copy', { method: 'POST', body: JSON.stringify(body) }),
  listMusicTracks: (params?: Record<string, unknown>) =>
    crmFetch(`/social-marketing/music-tracks${buildQs(params)}`),

  // ── Publish flow (per-platform fanout) ────────────────────────────
  publishPost: (id: string, body?: Record<string, unknown>) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/publish`, body ? { method: 'POST', body: JSON.stringify(body) } : { method: 'POST' }),
  publishStatus: (id: string) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/publish-status`),
  retryPublish: (id: string, publishRowId: string) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/publish/${encodeURIComponent(publishRowId)}/retry`, { method: 'POST' }),

  // ── Connected accounts ────────────────────────────────────────────
  listAccounts: (params?: Record<string, unknown>) =>
    crmFetch(`/social-accounts${buildQs(params)}`),
  getAccount: (id: string) =>
    crmFetch(`/social-accounts/${encodeURIComponent(id)}`),
  upsertAccount: (body: Record<string, unknown>) =>
    crmFetch('/social-accounts', { method: 'POST', body: JSON.stringify(body) }),
  disconnectAccount: async (id: string) => {
    await crmFetch(`/social-accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  oauthStartUrl: (platform: string, returnTo?: string): string => {
    const PROVIDER_FOR: Record<string, string> = { instagram: 'meta', facebook: 'meta', tiktok: 'tiktok' };
    const provider = PROVIDER_FOR[platform] || platform;
    const u = new URL(CRM_BASE() + `/oauth/${encodeURIComponent(provider)}/start`, window.location.origin);
    if (returnTo) u.searchParams.set('return_to', returnTo);
    const user = getUser();
    if (user?.orgId) u.searchParams.set('org_id', user.orgId);
    if (user?.id)    u.searchParams.set('agent_id', user.id);
    return u.toString();
  },

  // ── Insights / analytics ──────────────────────────────────────────
  getInsights: (id: string, opts: { platform?: string; window?: string } = {}) =>
    crmFetch(`/social-posts/${encodeURIComponent(id)}/insights${buildQs(opts as Record<string, unknown>)}`),
  getInsightsLeaderboard: (opts: { window?: string; platform?: string; limit?: number } = {}) =>
    crmFetch(`/social-posts/insights/leaderboard${buildQs(opts as Record<string, unknown>)}`),
  getInsightsListings: (opts: { window?: string; platform?: string; limit?: number } = {}) =>
    crmFetch(`/social-posts/insights/listings${buildQs(opts as Record<string, unknown>)}`),
  getInsightsHashtags: (opts: { window?: string; limit?: number; minPosts?: number } = {}) =>
    crmFetch(`/social-posts/insights/hashtags${buildQs(opts as Record<string, unknown>)}`),
  getInsightsTiming: (opts: { window?: string; platform?: string } = {}) =>
    crmFetch(`/social-posts/insights/timing${buildQs(opts as Record<string, unknown>)}`),
};

// ── vListingsApi ─────────────────────────────────────────────────────
// Backs the Social Marketing → Pick a Listing modal and the future
// Listings page. The backend serves the listings DB at GET /listings
// with full photos array + description + beds/baths/sqft/price — which
// the SocialPostGenerator needs to populate the photo strip, narration
// script, and overlay text. Without this wired, the composer would only
// see a synthetic listing built from the post's single primaryPhoto +
// listingAddr, which is why the composer was showing 1 photo and an
// empty narration script.
export const vListingsApi = {
  list: async (filters: Record<string, unknown> = {}) => {
    const raw = await crmFetch(`/listings${buildQs(filters)}`);
    return {
      data: unwrapList(raw),
      total: (raw as { total?: number })?.total ?? 0,
      page:  (raw as { page?:  number })?.page,
      limit: (raw as { limit?: number })?.limit,
    };
  },
  get: (id: string) =>
    crmFetch(`/listings/${encodeURIComponent(id)}`),
};
// ── vPortfolioApi ────────────────────────────────────────────────────
// Full method surface mirroring window.vPortfolioApi in the original
// crm/js/api-client.js (the legacy Listings/Portfolio/Inbox components
// call these directly). The initial port only shipped getAccountsByAgent,
// which left the Listings tab's Save Search, portfolio-status pills, and
// chat panel broken ("listAccountsForAgent is not a function"). Each
// method maps to the same Portfolio API endpoint the original used.
export const vPortfolioApi = {
  base: PORTFOLIO_BASE,
  // Low-level verbs — calling code uses these for endpoints without a helper.
  get:    (path: string, params?: Record<string, unknown>) => portfolioFetch(path + buildQs(params)),
  post:   (path: string, body?: unknown) => portfolioFetch(path, { method: 'POST',  body: JSON.stringify(body ?? {}) }),
  patch:  (path: string, body?: unknown) => portfolioFetch(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  delete: (path: string) => portfolioFetch(path, { method: 'DELETE' }),
  health: () => portfolioFetch('/health'),

  // Accounts. listAccountsForAgent is the name the legacy code expects;
  // getAccountsByAgent is kept as a back-compat alias for the first port.
  listAccountsForAgent: () => portfolioFetch('/accounts/by-agent'),
  getAccountsByAgent:   () => portfolioFetch('/accounts/by-agent'),
  getAccountMembers:    (accountId: string) => portfolioFetch(`/accounts/${accountId}/members`),

  // Saved searches (powers the Listings tab's Save Search modal).
  listSavedSearches: (accountId: string, opts?: { includeArchived?: boolean }) =>
    portfolioFetch('/saved-searches' + buildQs({ accountId, includeArchived: opts?.includeArchived ? true : undefined })),
  createSavedSearch: (accountId: string, name: string, criteria: unknown, alertFrequency?: string) =>
    portfolioFetch('/saved-searches', { method: 'POST', body: JSON.stringify({ accountId, name, criteria, alertFrequency: alertFrequency || 'off' }) }),
  updateSavedSearch: (id: string, patch: unknown) =>
    portfolioFetch(`/saved-searches/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteSavedSearch: (id: string) =>
    portfolioFetch(`/saved-searches/${id}`, { method: 'DELETE' }),

  // Saved listings (portfolio-status pills on listing rows).
  listSavedListings: (accountId: string, status?: string) =>
    portfolioFetch('/saved-listings' + buildQs({ accountId, status })),
  suggestListing: (accountId: string, listingId: string, notes?: string) =>
    portfolioFetch('/saved-listings', { method: 'POST', body: JSON.stringify({ accountId, listingId, status: 'Suggested', notes: notes || undefined }) }),
  setListingStatus: (id: string, status: string) =>
    portfolioFetch(`/saved-listings/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Listing messages (chat panel).
  listMessages: (accountId: string, listingId?: string) =>
    portfolioFetch('/listing-messages' + buildQs({ accountId, listingId })),
  sendMessage: (accountId: string, listingId: string | null, body: string) =>
    portfolioFetch('/listing-messages', { method: 'POST', body: JSON.stringify({ accountId, listingId, body }) }),
  markMessageRead: (id: string) =>
    portfolioFetch(`/listing-messages/${id}/read`, { method: 'PATCH' }),

  // Notifications.
  listNotifications: (unread?: boolean) =>
    portfolioFetch('/notifications' + buildQs({ unread: unread ? true : undefined })),
  notificationsUnreadCount: () => portfolioFetch('/notifications/unread-count'),
  markNotificationRead: (id: string) => portfolioFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => portfolioFetch('/notifications/mark-all-read', { method: 'POST' }),
};

// Expose on window so any ported component that still references
// `window.vApi` (etc.) keeps working unchanged — matches the original
// global pattern. This preserves the seam without forcing every
// component to import the modules.
if (typeof window !== 'undefined') {
  // @ts-expect-error: legacy globals from the original codebase
  window.vApi = vApi;
  // @ts-expect-error
  window.vSocialApi = vSocialApi;
  // @ts-expect-error
  window.vListingsApi = vListingsApi;
  // @ts-expect-error
  window.vPortfolioApi = vPortfolioApi;
}
