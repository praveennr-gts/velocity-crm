"use client";
// ─────────────────────────────────────────────────────────────────────
// CRM API client — adapted from crm/app/src/api/client.ts for Next.js.
// Uses Zustand crm-auth store (synced from NextAuth via SessionSync).
// All method names and field mappers preserved unchanged.
// ─────────────────────────────────────────────────────────────────────

import { getToken, getUser, useAuth } from "@/store/crm-auth";

const IS_DEV = process.env.NODE_ENV === "development";
const DEV_ORG_ID   = process.env.NEXT_PUBLIC_DEV_ORG_ID   ?? "5c274a55-c486-4427-91f8-10daefce9021";
const DEV_AGENT_ID = process.env.NEXT_PUBLIC_DEV_AGENT_ID ?? "41b102b3-2799-42af-9661-963dbc5d8108";

declare global {
  interface Window {
    VELOCITY_API_BASE?: string;
    VELOCITY_PORTFOLIO_API_BASE?: string;
    VELOCITY_DOTNET_API_BASE?: string;
  }
}

// A queued/sent email in the server-side outbox (SendGrid send). Shape per
// docs/team/mike-email-send-outbox.md — GET /api/email/outbox item (.NET API).
export interface OutboxEmail {
  id: string;
  toAddress: string;
  subject: string;
  status: "queued" | "sending" | "sent" | "bounced" | "failed" | "cancelled";
  sentAt?: string | null;
  retryCount?: number;
  errorMessage?: string | null;
  contactId?: string | null;
  createdAt?: string;
}

const CRM_BASE      = () => (typeof window !== "undefined" ? window.VELOCITY_API_BASE          : null) ?? "/api";
const PORTFOLIO_BASE = () => (typeof window !== "undefined" ? window.VELOCITY_PORTFOLIO_API_BASE : null) ?? "/portfolio-api";
const DOTNET_BASE   = () => (typeof window !== "undefined" ? window.VELOCITY_DOTNET_API_BASE   : null) ?? "/dotnet-api";

async function crmFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const token   = getToken();
  const user    = getUser();
  const orgId   = user?.orgId || (IS_DEV ? DEV_ORG_ID   : "");
  const agentId = user?.id    || (IS_DEV ? DEV_AGENT_ID : "");
  const headers: Record<string, string> = {};
  if (init.body !== undefined && init.body !== null) headers["Content-Type"] = "application/json";
  if (IS_DEV) { headers["X-Dev-Org-Id"] = orgId; headers["X-Dev-Agent-Id"] = agentId; }
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (init.headers) Object.assign(headers, init.headers as Record<string, string>);
  const res = await fetch(CRM_BASE() + path, { ...init, headers });
  if (res.status === 401) {
    let msg = "Unauthorized";
    try { const body = await res.json() as { message?: string }; if (body?.message) msg = body.message; } catch { /* ignore */ }
    if (token) { useAuth.getState().logout(); if (typeof window !== "undefined") window.location.href = "/login"; }
    throw new Error(msg);
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const body = await res.json() as { message?: string }; if (body?.message) msg = body.message; } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

// Same base URL + dev-header / JWT auth as crmFetch, but WITHOUT the
// "401 → logout + redirect to /login" behavior. The Google server-side OAuth
// endpoints return 401 to mean "no Google connection for this agent" (the UI
// should prompt Connect) — that is NOT a CRM session failure, so it must not
// tear down the user's login. Returns the raw Response; callers decide.
async function crmFetchRaw(path: string, init: RequestInit = {}): Promise<Response> {
  const token   = getToken();
  const user    = getUser();
  const orgId   = user?.orgId || (IS_DEV ? DEV_ORG_ID   : "");
  const agentId = user?.id    || (IS_DEV ? DEV_AGENT_ID : "");
  const headers: Record<string, string> = {};
  if (init.body !== undefined && init.body !== null) headers["Content-Type"] = "application/json";
  if (IS_DEV) { headers["X-Dev-Org-Id"] = orgId; headers["X-Dev-Agent-Id"] = agentId; }
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (init.headers) Object.assign(headers, init.headers as Record<string, string>);
  return fetch(CRM_BASE() + path, { ...init, headers });
}

async function portfolioFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const user = useAuth.getState().user;
  if (!user) throw new Error("Portfolio API requires an authenticated user");
  const res = await fetch(PORTFOLIO_BASE() + path, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Portfolio-Auth-Type": "agent", "X-Portfolio-Agent-Id": user.id, ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`Portfolio HTTP ${res.status}`);
  if (res.status === 204) return null;
  return res.json();
}

async function dotnetFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const token   = getToken();
  const user    = getUser();
  const orgId   = user?.orgId || (IS_DEV ? DEV_ORG_ID   : "");
  const agentId = user?.id    || (IS_DEV ? DEV_AGENT_ID : "");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (IS_DEV) { headers["X-Dev-Org-Id"] = orgId; headers["X-Dev-Agent-Id"] = agentId; }
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (init.headers) Object.assign(headers, init.headers as Record<string, string>);
  const res = await fetch(DOTNET_BASE() + path, { ...init, headers });
  if (res.status === 401) {
    if (token) { useAuth.getState().logout(); if (typeof window !== "undefined") window.location.href = "/login"; }
    throw new Error("Unauthorized");
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const body = await res.json() as { message?: string }; if (body?.message) msg = body.message; } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

// ── Types ─────────────────────────────────────────────────────────────
export interface ApiContactPerson { id: string; contactId: string; role?: string; name?: string; email?: string; phone1?: string; phone1Type?: string; phone2?: string; company?: string; title?: string; address?: string; city?: string; state?: string; zip?: string; sortOrder: number; }
export interface ApiContactRecord { id: string; orgId: string; agentId?: string; displayAs: string; name: string; firstName?: string; lastName?: string; email?: string; phone1?: string; phone1Type?: string; phone2?: string; company?: string; title?: string; address?: string; city?: string; state?: string; zip?: string; status?: string; source?: string; score: number; notes?: string; types: string[]; tagLabels: string[]; groupLabels: string[]; providerRemovedAt?: string | null; createdAt: string; updatedAt: string; people?: ApiContactPerson[]; emails?: unknown[]; phones?: unknown[]; addresses?: unknown[]; tags?: unknown[]; contactTypes?: unknown[]; }
export interface ApiContactsPage { items: ApiContactRecord[]; total: number; from: number; to: number; }
export interface ApiTask { id: string; title: string; dueAt: string | null; completedAt: string | null; contactId: string | null; message?: string | null; }
export interface ApiDeal { id: string; title: string; value: number | null; stage: string; closeDate: string | null; notes: string | null; contactId: string | null; }
export interface ApiContactNote { id: string; body: string; createdAt: string; }
export interface ApiContactCampaign { id: string; dripEmailId: number; name: string; dripStatus: number; contactStatus: number; enrolledAt: string; emailsSent: number; opens: number; clicks: number; }

// ── vDotnetApi ────────────────────────────────────────────────────────
export const vDotnetApi = {
  getContacts: async (params: { from?: number; to?: number; search?: string; status?: string } = {}): Promise<ApiContactsPage> => {
    const qs = new URLSearchParams();
    if (params.from   != null) qs.set("from",   String(params.from));
    if (params.to     != null) qs.set("to",     String(params.to));
    if (params.search)         qs.set("search", params.search);
    if (params.status)         qs.set("status", params.status);
    return dotnetFetch(`/api/contacts${qs.toString() ? "?" + qs.toString() : ""}`) as Promise<ApiContactsPage>;
  },
  getContact: async (id: string): Promise<ApiContactRecord | null> => {
    try { return dotnetFetch(`/api/contacts/${encodeURIComponent(id)}`) as Promise<ApiContactRecord>; } catch { return null; }
  },
  updateContact: (id: string, patch: Partial<ApiContactRecord>) =>
    dotnetFetch(`/api/contacts/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }),
  createContact: (data: Partial<ApiContactRecord>) =>
    dotnetFetch("/api/contacts", { method: "POST", body: JSON.stringify(data) }) as Promise<ApiContactRecord>,
  deleteContact: (id: string) =>
    dotnetFetch(`/api/contacts/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getListings: async (params: { view?: string; from?: number; to?: number; keyword?: string; status?: string; location?: string; priceMin?: number; priceMax?: number; beds?: number; bathsMin?: number; propertyType?: string; sqftMin?: number; sqftMax?: number; acresMin?: number; acresMax?: number; amenities?: string; } = {}): Promise<{ status: boolean; data?: { totalListingCount: number; listings: unknown[] } }> => {
    const qs = new URLSearchParams();
    if (params.view)         qs.set("view",         params.view);
    if (params.from != null) qs.set("from",         String(params.from));
    if (params.to   != null) qs.set("to",           String(params.to));
    if (params.keyword)      qs.set("keyword",      params.keyword);
    if (params.status)       qs.set("status",       params.status);
    if (params.priceMin)     qs.set("priceMin",     String(params.priceMin));
    if (params.priceMax)     qs.set("priceMax",     String(params.priceMax));
    if (params.beds)         qs.set("beds",         String(params.beds));
    if (params.propertyType) qs.set("propertyType", params.propertyType);
    if (params.bathsMin)     qs.set("bathsMin",     String(params.bathsMin));
    if (params.sqftMin)      qs.set("sqftMin",      String(params.sqftMin));
    if (params.sqftMax)      qs.set("sqftMax",      String(params.sqftMax));
    if (params.acresMin)     qs.set("acresMin",     String(params.acresMin));
    if (params.acresMax)     qs.set("acresMax",     String(params.acresMax));
    if (params.amenities)    qs.set("amenities",    params.amenities);
    if (params.location)     qs.set("location",     params.location);
    return dotnetFetch(`/api/listings${qs.toString() ? "?" + qs.toString() : ""}`) as Promise<{ status: boolean; data?: { totalListingCount: number; listings: unknown[] } }>;
  },
  getListing: (id: string) => dotnetFetch(`/api/listings/${encodeURIComponent(id)}`),
  getListingSearchFilters: () => dotnetFetch("/api/listings/search-filters"),
﻿  // Location autocomplete — mirrors StatsHandler GetFullLocationSuggestGrouped.
  getLocationSuggest: (keyword: string, includeAgent = false) =>
    dotnetFetch(`/api/location/suggest?keyword=${encodeURIComponent(keyword)}&includeAgent=${includeAgent}`),  getTasks: async (params: { contactId?: string; limit?: number } = {}): Promise<ApiTask[]> => {
    const qs = new URLSearchParams();
    if (params.contactId) qs.set("contactId", params.contactId);
    if (params.limit)     qs.set("limit", String(params.limit));
    const raw = await dotnetFetch(`/api/tasks${qs.toString() ? "?" + qs.toString() : ""}`);
    return (Array.isArray(raw) ? raw : []) as ApiTask[];
  },
  createTask: (data: { contactId?: string | null; title: string; dueAt?: string | null; completedAt?: string | null; message?: string | null }) =>
    dotnetFetch("/api/tasks", { method: "POST", body: JSON.stringify(data) }) as Promise<ApiTask>,
  updateTask: (id: string, patch: { title?: string; dueAt?: string | null; completedAt?: string | null; message?: string | null }) =>
    dotnetFetch(`/api/tasks/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }) as Promise<ApiTask>,
  deleteTask: (id: string) => dotnetFetch(`/api/tasks/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getDeals: async (params: { contactId?: string; limit?: number } = {}): Promise<ApiDeal[]> => {
    const qs = new URLSearchParams();
    if (params.contactId) qs.set("contactId", params.contactId);
    if (params.limit)     qs.set("limit", String(params.limit));
    const raw = await dotnetFetch(`/api/deals${qs.toString() ? "?" + qs.toString() : ""}`);
    return (Array.isArray(raw) ? raw : []) as ApiDeal[];
  },
  createDeal: (data: { contactId?: string | null; title: string; value?: number | null; stage?: string; closeDate?: string | null; notes?: string | null }) =>
    dotnetFetch("/api/deals", { method: "POST", body: JSON.stringify(data) }) as Promise<ApiDeal>,
  updateDeal: (id: string, patch: { title?: string; value?: number | null; stage?: string; closeDate?: string | null; notes?: string | null }) =>
    dotnetFetch(`/api/deals/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }) as Promise<ApiDeal>,
  deleteDeal: (id: string) => dotnetFetch(`/api/deals/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getNotes: async (contactId: string, params: { from?: number; to?: number } = {}): Promise<{ items: ApiContactNote[]; total: number }> => {
    const qs = new URLSearchParams();
    if (params.from !== undefined) qs.set("from", String(params.from));
    if (params.to   !== undefined) qs.set("to",   String(params.to));
    const raw = await dotnetFetch(`/api/contacts/${encodeURIComponent(contactId)}/notes${qs.toString() ? "?" + qs.toString() : ""}`);
    const r = raw as { items?: unknown[]; total?: number };
    const items = ((r?.items ?? []) as Array<Record<string, unknown>>).map((n) => ({ ...n, body: (n.body ?? n.content ?? "") as string }));
    return { items: items as unknown as ApiContactNote[], total: r?.total ?? 0 };
  },
  createNote: (contactId: string, body: string) =>
    dotnetFetch(`/api/contacts/${encodeURIComponent(contactId)}/notes`, { method: "POST", body: JSON.stringify({ body }) }) as Promise<ApiContactNote>,
  deleteNote: (contactId: string, noteId: string) =>
    dotnetFetch(`/api/contacts/${encodeURIComponent(contactId)}/notes/${encodeURIComponent(noteId)}`, { method: "DELETE" }),
  updateNote: (contactId: string, noteId: string, body: string) =>
    dotnetFetch(`/api/contacts/${encodeURIComponent(contactId)}/notes/${encodeURIComponent(noteId)}`, { method: "PUT", body: JSON.stringify({ body }) }) as Promise<ApiContactNote>,
  getCampaigns: async (contactId: string): Promise<ApiContactCampaign[]> => {
    const raw = await dotnetFetch(`/api/contacts/${encodeURIComponent(contactId)}/campaigns`);
    return (Array.isArray(raw) ? raw : []) as ApiContactCampaign[];
  },

  // ── Email send + offline outbox (server-side via SendGrid) ────────────────
  // Real backend per docs/team/mike-email-send-outbox.md (.NET API). Sending is
  // server-side — independent of the Gmail OAuth connection (Gmail is pull-only
  // now, Decision #5). `sendEmail` enqueues and returns 202 { id, status,
  // createdAt }; delivery + the CRM "email_sent" activity happen server-side on
  // SendGrid's webhook. `transport` is intentionally omitted so the backend
  // applies its own default. There is NO client retry — the worker retries with
  // backoff automatically (max 5); only a still-queued row can be cancelled.
  // `cc` / `bcc` are arrays of email addresses (omitted when empty). NOTE: these
  // are not in Jeya's current spec — flagged as a required backend addition
  // (request fields + email_outbox columns + SendGrid cc/bcc). The .NET binder
  // ignores unknown fields, so sending them is safe until the backend honors them.
  sendEmail: (msg: { toAddress: string; subject: string; bodyHtml: string; bodyText?: string; contactId?: string | null; cc?: string[]; bcc?: string[] }) =>
    dotnetFetch("/api/email/send", { method: "POST", body: JSON.stringify(msg) }) as Promise<{ id: string; status: OutboxEmail["status"]; createdAt: string }>,
  getOutbox: (params: { status?: string; contactId?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null) qs.set(k, String(v)); });
    return dotnetFetch(`/api/email/outbox${qs.toString() ? "?" + qs.toString() : ""}`) as Promise<{ items: OutboxEmail[]; total: number; page: number }>;
  },
  cancelOutbox: (id: string) =>
    dotnetFetch(`/api/email/outbox/${encodeURIComponent(id)}`, { method: "DELETE" }) as Promise<{ id: string; status: "cancelled" }>,

  // ── Email signature (per-agent, server-persisted) ─────────────────────────
  // Durable replacement for the old localStorage store (CLM-19692). GET returns
  // the saved signature HTML or null (null → the UI shows DEFAULT_SIGNATURE_HTML);
  // PUT { signature } persists it, and PUT { signature: null } resets to default.
  // Returns 204 (→ null). Both are JWT-gated via dotnetFetch's Bearer header.
  getSignature: () =>
    dotnetFetch("/api/email/signature") as Promise<{ signature: string | null }>,
  setSignature: (signature: string | null) =>
    dotnetFetch("/api/email/signature", { method: "PUT", body: JSON.stringify({ signature }) }) as Promise<null>,
};

// ── User management (CLM-19650 — page for the CLM-19648 endpoints) ──────────
// Admin-facing org-user directory. All calls hit the .NET API and are JWT-gated
// via dotnetFetch. List/get are any-authenticated; status/role mutations enforce
// the RequireAdmin policy (owner|admin) server-side. GET /api/users returns a
// bare OrgUser[] (no total-count envelope), so page/pageSize are the only paging
// controls — "there may be more" is inferred from a full-length page.
export type UserRole   = "owner" | "admin" | "manager" | "agent";
export type UserStatus = "active" | "inactive";
export type UserType   = "broker" | "agent";

export interface OrgUser {
  id:              string;
  orgId:           string;
  firstName:       string | null;
  lastName:        string | null;
  email:           string | null;
  phone:           string | null;
  agentTitle:      string | null;
  profileImageUrl: string | null;
  role:            UserRole;
  status:          UserStatus;
  userType:        UserType;
  crmEnabled:      boolean;
  createdAt:       string;
  deletedAt:       string | null;
}

export interface UserListParams { role?: UserRole; status?: UserStatus; userType?: UserType; page?: number; pageSize?: number; }
export interface UserProfilePatch { firstName?: string | null; lastName?: string | null; phone?: string | null; agentTitle?: string | null; }

export const vUsersApi = {
  list: (params: UserListParams = {}) => {
    const qs = new URLSearchParams();
    if (params.role)             qs.set("role",     params.role);
    if (params.status)           qs.set("status",   params.status);
    if (params.userType)         qs.set("userType", params.userType);
    if (params.page     !== undefined) qs.set("page",     String(params.page));
    if (params.pageSize !== undefined) qs.set("pageSize", String(params.pageSize));
    return dotnetFetch(`/api/users${qs.toString() ? "?" + qs.toString() : ""}`) as Promise<OrgUser[]>;
  },
  get: (id: string) =>
    dotnetFetch(`/api/users/${encodeURIComponent(id)}`) as Promise<OrgUser>,
  updateProfile: (id: string, patch: UserProfilePatch) =>
    dotnetFetch(`/api/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }) as Promise<null>,
  updateStatus: (id: string, status: UserStatus) =>
    dotnetFetch(`/api/users/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status }) }) as Promise<null>,
  updateRole: (id: string, role: UserRole) =>
    dotnetFetch(`/api/users/${encodeURIComponent(id)}/role`, { method: "PATCH", body: JSON.stringify({ role }) }) as Promise<{ message: string }>,
  // Admin-only: email an activation invite to an existing (e.g. BWS self-registered)
  // user so they can set a password and activate. targetAgentId is the app_user id
  // — the same value as OrgUser.id. Returns the invite link for manual sharing.
  invite: (targetAgentId: string) =>
    dotnetFetch("/api/auth/invite", { method: "POST", body: JSON.stringify({ targetAgentId }) }) as Promise<{ invite_link: string; expires_at: string }>,
};

// ── Field mappers ─────────────────────────────────────────────────────
interface ApiContact { displayAs?: string; addedDate?: string; createdAt?: string; tagLabels?: string[]; groupLabels?: string[]; [k: string]: unknown }
function contactFromApi(c: ApiContact | null): unknown {
  if (!c) return c;
  // `created` drives the "Created {date}" baseline in Last Action. Prefer the
  // user-set addedDate, then any existing `created`, then fall back to the row's
  // createdAt timestamp (always populated via defaultNow) sliced to YYYY-MM-DD.
  // Without the createdAt fallback, synced/imported contacts (which never get an
  // addedDate) showed "— Created" with no date. fmtD wants YYYY-MM-DD, so slice.
  const ca = c.createdAt ? String(c.createdAt).slice(0, 10) : "";
  return { ...c, created: c.addedDate || (c as { created?: string }).created || ca || "", tags: c.tagLabels || (c as { tags?: string[] }).tags || [], groups: c.groupLabels || (c as { groups?: string[] }).groups || [], displayAs: c.displayAs === "company" ? "company" : "individual" };
}
interface ApiActivity { contactId?: string; type?: string; subtype?: string; message?: string; location?: string; durationMinutes?: number | null; [k: string]: unknown }
function activityFromApi(a: ApiActivity | null): unknown {
  if (!a) return a;
  return { ...a, cid: a.contactId || (a as { cid?: string }).cid || "", t: a.type || (a as { t?: string }).t || "", sub: a.subtype || (a as { sub?: string }).sub || "", m: a.message || (a as { m?: string }).m || "", l: a.location || (a as { l?: string }).l || "", n: (a as { n?: string }).n || "", duration: a.durationMinutes != null ? a.durationMinutes : (a as { duration?: number | null }).duration ?? null };
}
interface ApiLead { receivedAt?: string; [k: string]: unknown }
function leadFromApi(l: ApiLead | null): unknown {
  if (!l) return l;
  return { ...l, date: l.receivedAt ? String(l.receivedAt).slice(0, 10) : ((l as { date?: string }).date || "") };
}
function unwrapList(res: unknown): unknown[] {
  if (Array.isArray(res)) return res;
  const r = res as { data?: unknown[]; items?: unknown[] };
  return r?.data || r?.items || [];
}
const CONTACT_NULLABLE_FIELDS = ["email", "phone1", "phone2", "addedDate", "lastContact", "birthday"];
function nullifyEmpty(o: Record<string, unknown>, fields: string[]) { for (const f of fields) if (o[f] === "") o[f] = null; return o; }
export type ContactToApiInput = Partial<{ id: string; name: string; displayAs: string; status: string; source: string | null; types: string[]; tags: string[]; groups: string[]; email: string | null; phone1: string | null; phone1Type: string; phone2: string | null; phone2Type: string; company: string; title: string; birthday: string; address: string; city: string; state: string; zip: string; country: string; resourceName: string | null; syncId: string | null; syncSource: unknown; providerRemovedAt: string | null; }>;
function contactToApi(c: ContactToApiInput): Record<string, unknown> {
  const o: Record<string, unknown> = { ...c };
  if (o.displayAs === "individual") o.displayAs = "person";
  if (o.status === "None") o.status = "";
  if ("tags" in o)   { o.tagLabels   = o.tags;   delete o.tags; }
  if ("groups" in o) { o.groupLabels = o.groups; delete o.groups; }
  delete o.created; delete o.people; delete o.id; delete o.orgId; delete o.agentId; delete o.createdAt; delete o.updatedAt; delete o.deletedAt;
  return nullifyEmpty(o, CONTACT_NULLABLE_FIELDS);
}
export type ActivityToApiInput = Partial<{ id: string; cid: string; contactId: string; t: string; type: string; sub: string; subtype: string; m: string; message: string; l: string; location: string; duration: number | null; durationMinutes: number | null; d: string; dt: string; status: string; subject: string; n: string; personId: string | null; invitees: Array<{ email?: string; name?: string; source?: string }> | null; source: string; direction: 'inbound' | 'outbound' | null; externalId: string | null; externalEtag: string | null; }>;
function activityToApi(a: ActivityToApiInput): Record<string, unknown> {
  const o: Record<string, unknown> = { ...a };
  if ("cid" in o) { o.contactId = o.cid; delete o.cid; }
  if ("t"   in o) { o.type      = o.t;   delete o.t; }
  if ("sub" in o) { o.subtype   = o.sub; delete o.sub; }
  if ("m"   in o) { o.message   = o.m;   delete o.m; }
  if ("l"   in o) { o.location  = o.l;   delete o.l; }
  if ("duration" in o) { o.durationMinutes = o.duration; delete o.duration; }
  delete o.n; delete o.id; delete o.orgId; delete o.agentId; delete o.createdAt; delete o.updatedAt; delete o.deletedAt;
  if (o.d === "") o.d = null;
  if (o.dt === "") o.dt = null;
  return o;
}
function buildQs(params: Record<string, unknown> | undefined): string {
  if (!params) return "";
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) { if (v === undefined || v === null) continue; qs.set(k, String(v)); }
  const s = qs.toString();
  return s ? "?" + s : "";
}

// ── vApi ──────────────────────────────────────────────────────────────
export const vApi = {
  getActiveAgent: () => { const u = getUser(); if (!u) return null; return { id: u.id, orgId: u.orgId, name: u.name, email: u.email }; },
  login: (email: string, password: string) => crmFetch("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }) as Promise<{ token: string; user: import("@/store/crm-auth").AuthUser }>,
  resetDemo: () => crmFetch("/admin/reset-demo", { method: "POST", body: "{}" }) as Promise<{ mode: "reseed" | "reclone"; counts: { contacts: number; activities: number; leads: number; people?: number } }>,

  // ── Dismissed provider contacts ──────────────────────────────────────────
  getDismissed: (provider: string) =>
    crmFetch(`/dismissed?provider=${encodeURIComponent(provider)}`) as Promise<{ data: { provider: string; providerId: string }[] }>,
  // Scalable per-sync filter: send only the current page's provider IDs, get
  // back the dismissed subset (index-backed ANY() lookup). Bounded by page
  // size — never pulls the agent's full dismissal history. Preferred over
  // getDismissed for the sync orchestration.
  checkDismissed: (provider: string, providerIds: string[]) =>
    crmFetch("/dismissed/check", { method: "POST", body: JSON.stringify({ provider, providerIds }) }) as Promise<{ dismissed: string[] }>,
  addDismissed: (provider: string, providerId: string) =>
    crmFetch("/dismissed", { method: "POST", body: JSON.stringify({ provider, providerId }) }) as Promise<{ ok: boolean }>,
  bulkDismissed: (provider: string, providerIds: string[]) =>
    crmFetch("/dismissed/bulk", { method: "POST", body: JSON.stringify({ provider, providerIds }) }) as Promise<{ ok: boolean; inserted: number }>,
  removeDismissed: (provider: string, providerId: string) =>
    crmFetch("/dismissed", { method: "DELETE", body: JSON.stringify({ provider, providerId }) }) as Promise<null>,

  // ── Agent sync preferences ───────────────────────────────────────────────
  // Durable server-side replacement for localStorage-only sync preferences.
  // contactPushOptIn: null = never decided | true = opted in | false = opted out
  getSyncPrefs: () =>
    crmFetch('/sync-prefs') as Promise<{ contactPushOptIn: boolean | null }>,
  setSyncPrefs: (prefs: { contactPushOptIn?: boolean | null }) =>
    crmFetch('/sync-prefs', { method: 'PUT', body: JSON.stringify(prefs) }) as Promise<{ ok: boolean }>,

  // Email send + outbox moved to vDotnetApi (real .NET backend, /api/email/*).

  // ── Contact sync tokens ──────────────────────────────────────────────────
  getSyncToken: (provider: string) =>
    crmFetch(`/sync-token?provider=${encodeURIComponent(provider)}`) as Promise<{ data: { syncToken: string | null; syncedAt: string | null } | null }>,
  putSyncToken: (provider: string, syncToken: string) =>
    crmFetch("/sync-token", { method: "PUT", body: JSON.stringify({ provider, syncToken, syncedAt: new Date().toISOString() }) }) as Promise<{ ok: boolean }>,
  getContacts: async (params: { from?: number; to?: number; search?: string; status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.from !== undefined) qs.set("from", String(params.from));
    if (params.to !== undefined)   qs.set("to",   String(params.to));
    if (params.search) qs.set("search", params.search);
    if (params.status) qs.set("status", params.status);
    const [rawContacts, rawPeople] = await Promise.all([
      crmFetch(`/contacts${qs.toString() ? "?" + qs.toString() : ""}`),
      crmFetch("/people").catch(() => ({ data: [] })),
    ]);
    const contactsArr = unwrapList(rawContacts);
    const peopleArr   = unwrapList(rawPeople);
    const peopleByContact: Record<string, Array<Record<string, unknown>>> = {};
    for (const p of peopleArr) { const cid = (p as { contactId?: string }).contactId; if (!cid) continue; (peopleByContact[cid] ||= []).push(p as Record<string, unknown>); }
    for (const cid of Object.keys(peopleByContact)) { peopleByContact[cid].sort((a, b) => Number((a as { sortOrder?: number }).sortOrder ?? 0) - Number((b as { sortOrder?: number }).sortOrder ?? 0)); }
    return { items: contactsArr.map((c) => { const mapped = contactFromApi(c as ApiContact) as Record<string, unknown> & { id: string }; const subPeople = peopleByContact[mapped.id]; if (subPeople && subPeople.length > 0) mapped.people = subPeople; return mapped; }), total: (rawContacts as { total?: number })?.total ?? contactsArr.length };
  },
  getActivities: async (params: { contactId?: string; from?: string; to?: string; limit?: number } = {}) => { const qs = new URLSearchParams(); if (params.contactId) qs.set("contactId", params.contactId); if (params.from) qs.set("from", params.from); if (params.to) qs.set("to", params.to); if (params.limit) qs.set("limit", String(params.limit)); const raw = await crmFetch(`/activities${qs.toString() ? "?" + qs.toString() : ""}`); return { data: unwrapList(raw).map((a) => activityFromApi(a as ApiActivity)) }; },
  getCalendar: async (params: { from?: string; to?: string; contactId?: string; limit?: number } = {}) => { const qs = new URLSearchParams(); if (params.from) qs.set("from", params.from); if (params.to) qs.set("to", params.to); if (params.contactId) qs.set("contactId", params.contactId); qs.set("limit", String(params.limit ?? 500)); const raw = await crmFetch(`/calendar/events?${qs.toString()}`); return { data: unwrapList(raw).map((a) => activityFromApi(a as ApiActivity)) }; },
  getLeads: async (params: { from?: number; to?: number; search?: string; workflowStatus?: string } = {}) => { const qs = new URLSearchParams(); Object.entries(params).forEach(([k, v]) => { if (v !== undefined) qs.set(k, String(v)); }); const raw = await crmFetch(`/leads${qs.toString() ? "?" + qs.toString() : ""}`); const arr = unwrapList(raw); return { items: arr.map((l) => leadFromApi(l as ApiLead)), total: (raw as { total?: number })?.total ?? arr.length }; },
  getContact: async (id: string) => { const [rawContact, rawPeople] = await Promise.all([crmFetch(`/contacts/${id}`), crmFetch("/people").catch(() => ({ data: [] }))]); const mapped = contactFromApi(rawContact as ApiContact) as Record<string, unknown> & { id: string }; const peopleArr = unwrapList(rawPeople); const own = peopleArr.filter((p) => (p as { contactId?: string }).contactId === id); own.sort((a, b) => Number((a as { sortOrder?: number }).sortOrder ?? 0) - Number((b as { sortOrder?: number }).sortOrder ?? 0)); if (own.length > 0) mapped.people = own; return mapped; },
  updatePerson: (id: string, body: Record<string, unknown>) => crmFetch(`/people/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
  deletePerson: async (id: string) => { await crmFetch(`/people/${encodeURIComponent(id)}`, { method: "DELETE" }); },
  createPerson: async (body: Record<string, unknown>) => crmFetch("/people", { method: "POST", body: JSON.stringify(body) }),
  createContact: async (c: ContactToApiInput) => contactFromApi(await crmFetch("/contacts", { method: "POST", body: JSON.stringify(contactToApi(c)) }) as ApiContact),
  updateContact: async (id: string, patch: ContactToApiInput) => contactFromApi(await crmFetch(`/contacts/${id}`, { method: "PATCH", body: JSON.stringify(contactToApi(patch)) }) as ApiContact),
  deleteContact: async (id: string, source: 'crm' | 'provider' = 'crm') => { await crmFetch(`/contacts/${id}?source=${source}`, { method: "DELETE" }); },
  // De-dup merge: fold `mergeIds` into the survivor (`id`), setting the agent's
  // resolved field values on the survivor; the backend reassigns child records
  // (activities/notes/people) and soft-deletes the dupes. See
  // docs/features/contact-dedup.md. `fields` is mapped like a contact update
  // (tags→tagLabels, etc.). Lives on the .NET API (POST /api/contacts/:id/merge);
  // returns ContactDetail (same shape as GET /api/contacts/:id).
  mergeContacts: async (id: string, mergeIds: string[], fields: ContactToApiInput = {}) =>
    contactFromApi(await dotnetFetch(`/api/contacts/${id}/merge`, { method: "POST", body: JSON.stringify({ mergeIds, fields: contactToApi(fields) }) }) as ApiContact),
  // ── Recycle Bin (soft-deleted contacts) — see docs/RECYCLE_BIN.md ──
  // getTrash lists soft-deleted contacts (deleted_at IS NOT NULL), carrying
  // deletedAt through so the UI can show "Deleted N days ago". restore clears the
  // flag (+ un-dismisses, server-side); permanentDelete hard-deletes. These hit
  // endpoints the backend hasn't built yet, so callers use retry:false and treat
  // failure as an empty bin.
  getTrash: async (params: { from?: number; to?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.from !== undefined) qs.set("from", String(params.from));
    if (params.to !== undefined)   qs.set("to",   String(params.to));
    const raw = await crmFetch(`/contacts/trash${qs.toString() ? "?" + qs.toString() : ""}`);
    const arr = unwrapList(raw);
    return {
      items: arr.map((c) => {
        const mapped = contactFromApi(c as ApiContact) as Record<string, unknown> & { id: string };
        const src = c as { deletedAt?: unknown; deleted_at?: unknown };
        (mapped as { deletedAt?: unknown }).deletedAt = src.deletedAt ?? src.deleted_at ?? null;
        return mapped;
      }),
      total: (raw as { total?: number })?.total ?? arr.length,
    };
  },
  restoreContact: async (id: string) => crmFetch(`/contacts/${encodeURIComponent(id)}/restore`, { method: "POST" }),
  permanentDeleteContact: async (id: string) => { await crmFetch(`/contacts/${encodeURIComponent(id)}/permanent`, { method: "DELETE" }); },
  // Sub-person (group member) restore/purge — restore re-attaches to the parent
  // contact (clears people.deleted_at). See docs/RECYCLE_BIN.md.
  restorePerson: async (id: string) => crmFetch(`/people/${encodeURIComponent(id)}/restore`, { method: "POST" }),
  permanentDeletePerson: async (id: string) => { await crmFetch(`/people/${encodeURIComponent(id)}/permanent`, { method: "DELETE" }); },
  createActivity: async (a: ActivityToApiInput) => activityFromApi(await crmFetch("/activities", { method: "POST", body: JSON.stringify(activityToApi(a)) }) as ApiActivity),
  updateActivity: async (id: string, patch: ActivityToApiInput) => activityFromApi(await crmFetch(`/activities/${id}`, { method: "PATCH", body: JSON.stringify(activityToApi(patch)) }) as ApiActivity),
  deleteActivity: async (id: string) => { await crmFetch(`/activities/${id}`, { method: "DELETE" }); },
  deleteLead: async (id: string) => { await crmFetch(`/leads/${id}`, { method: "DELETE" }); },
  getContactStatusDefs: () => crmFetch("/contacts/status-defs") as Promise<unknown[]>,
  getContactTypeDefs:   () => crmFetch("/contacts/type-defs")   as Promise<unknown[]>,
  getLeadStatusDefs:    () => crmFetch("/leads/status-defs")    as Promise<unknown[]>,
  getLeadTypeDefs:      () => crmFetch("/leads/type-defs")      as Promise<unknown[]>,
  getSources: () => crmFetch("/contacts/lookup/sources") as Promise<Array<{ key: string; name: string }>>,
  getTags: async (): Promise<string[]> => { const raw = await crmFetch("/contacts/lookup/tags"); const arr = Array.isArray(raw) ? raw : ((raw as { data?: unknown[]; items?: unknown[] }).data ?? (raw as { items?: unknown[] }).items ?? []); return (arr as Array<{ name?: string; key?: string }>).map((t) => t.name ?? t.key ?? "").filter(Boolean).sort(); },
  bulkUpdateStatus: async (contactIds: string[], status: string) => { await crmFetch("/contacts/bulk/status", { method: "POST", body: JSON.stringify({ contactIds, status }) }); },

  // ── Google server-side OAuth (durable reconnect) ──────────────────
  // Used by public/oauth/google-serverflow.js via the window bridge set up in
  // store/provider.tsx. These intentionally use crmFetchRaw (no logout on 401)
  // because a 401 from /oauth/google/token means "not connected to Google",
  // not "CRM session expired". Gated behind VELOCITY_CONFIG.google.serverFlow.

  // POST the auth code from GIS initCodeClient; backend stores the encrypted
  // refresh token server-side and returns { connected, email } — never tokens.
  googleExchange: async (code: string, redirectUri?: string): Promise<{ connected: boolean; email: string | null }> => {
    const res = await crmFetchRaw("/oauth/google/exchange", {
      method: "POST",
      body: JSON.stringify({ code, ...(redirectUri ? { redirectUri } : {}) }),
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try { const b = await res.json() as { message?: string }; if (b?.message) msg = b.message; } catch { /* ignore */ }
      throw new Error(msg);
    }
    return res.json() as Promise<{ connected: boolean; email: string | null }>;
  },
  // GET a valid access token (backend refreshes server-side near expiry).
  // Returns null when there is no stored connection (401) so callers prompt
  // Connect instead of erroring.
  googleGetToken: async (): Promise<{ accessToken: string; expiresAt: string | null } | null> => {
    const res = await crmFetchRaw("/oauth/google/token", { method: "GET" });
    if (res.status === 401) return null;
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try { const b = await res.json() as { message?: string }; if (b?.message) msg = b.message; } catch { /* ignore */ }
      throw new Error(msg);
    }
    return res.json() as Promise<{ accessToken: string; expiresAt: string | null }>;
  },
  // Revoke at Google + delete the stored row. Best-effort.
  googleDisconnect: async (): Promise<void> => {
    try { await crmFetchRaw("/oauth/google/token", { method: "DELETE" }); } catch { /* best-effort */ }
  },
  // Server-side connection truth (multi-device): which providers this agent is
  // connected to, read from the encrypted-token table. Shape: {} when none, or
  // { google: { connected: true, email, connectedAt } }. Key is absent (not
  // `connected:false`) when disconnected; `email` may be null. Microsoft is NOT
  // in this endpoint (separate table) — its absence is "not applicable".
  getProviders: () =>
    crmFetch("/oauth/me/providers") as Promise<Record<string, { connected: boolean; email: string | null; connectedAt: string }>>,
};

// ── vSocialApi ────────────────────────────────────────────────────────
export const vSocialApi = {
  listPosts: async (params: { limit?: number; offset?: number; status?: string; listingId?: string } = {}) => { const raw = await crmFetch(`/social-posts${buildQs(params as Record<string, unknown>)}`); return { items: unwrapList(raw), total: (raw as { total?: number })?.total ?? 0 }; },
  getPost: (id: string) => crmFetch(`/social-posts/${encodeURIComponent(id)}`),
  createPost: (body: Record<string, unknown>) => crmFetch("/social-posts", { method: "POST", body: JSON.stringify(body) }),
  updatePost: (id: string, body: Record<string, unknown>) => crmFetch(`/social-posts/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
  deletePost: async (id: string) => { await crmFetch(`/social-posts/${encodeURIComponent(id)}`, { method: "DELETE" }); },
  renderPost: (id: string, body?: Record<string, unknown>) => crmFetch(`/social-posts/${encodeURIComponent(id)}/render`, body ? { method: "POST", body: JSON.stringify(body) } : { method: "POST" }),
  getRenderProgress: (id: string) => crmFetch(`/social-posts/${encodeURIComponent(id)}/render-progress`),
  synthesizeVoice: (id: string) => crmFetch(`/social-posts/${encodeURIComponent(id)}/synthesize-voice`, { method: "POST" }),
  generateCaption: (id: string, params?: Record<string, unknown>) => crmFetch(`/social-posts/${encodeURIComponent(id)}/generate-caption${buildQs(params)}`, { method: "POST" }),
  generateNarration: (id: string, params?: Record<string, unknown>) => crmFetch(`/social-posts/${encodeURIComponent(id)}/generate-narration${buildQs(params)}`, { method: "POST" }),
  generateCaptionStateless: (body: Record<string, unknown>) => crmFetch("/social-marketing/generate-caption", { method: "POST", body: JSON.stringify(body) }),
  generateNarrationStateless: (body: Record<string, unknown>) => crmFetch("/social-marketing/generate-narration", { method: "POST", body: JSON.stringify(body) }),
  synthesizeVoiceStateless: (body: Record<string, unknown>) => crmFetch("/social-marketing/synthesize-voice", { method: "POST", body: JSON.stringify(body) }),
  lintCopy: (body: Record<string, unknown>) => crmFetch("/social-marketing/lint-copy", { method: "POST", body: JSON.stringify(body) }),
  listMusicTracks: (params?: Record<string, unknown>) => crmFetch(`/social-marketing/music-tracks${buildQs(params)}`),
  publishPost: (id: string, body?: Record<string, unknown>) => crmFetch(`/social-posts/${encodeURIComponent(id)}/publish`, body ? { method: "POST", body: JSON.stringify(body) } : { method: "POST" }),
  publishStatus: (id: string) => crmFetch(`/social-posts/${encodeURIComponent(id)}/publish-status`),
  retryPublish: (id: string, publishRowId: string) => crmFetch(`/social-posts/${encodeURIComponent(id)}/publish/${encodeURIComponent(publishRowId)}/retry`, { method: "POST" }),
  listAccounts: (params?: Record<string, unknown>) => crmFetch(`/social-accounts${buildQs(params)}`),
  getAccount: (id: string) => crmFetch(`/social-accounts/${encodeURIComponent(id)}`),
  upsertAccount: (body: Record<string, unknown>) => crmFetch("/social-accounts", { method: "POST", body: JSON.stringify(body) }),
  disconnectAccount: async (id: string) => { await crmFetch(`/social-accounts/${encodeURIComponent(id)}`, { method: "DELETE" }); },
  oauthStartUrl: (platform: string, returnTo?: string): string => { const PROVIDER_FOR: Record<string, string> = { instagram: "meta", facebook: "meta", tiktok: "tiktok" }; const provider = PROVIDER_FOR[platform] || platform; const u = new URL(CRM_BASE() + `/oauth/${encodeURIComponent(provider)}/start`, window.location.origin); if (returnTo) u.searchParams.set("return_to", returnTo); const user = getUser(); if (user?.orgId) u.searchParams.set("org_id", user.orgId); if (user?.id) u.searchParams.set("agent_id", user.id); return u.toString(); },
  getInsights: (id: string, opts: { platform?: string; window?: string } = {}) => crmFetch(`/social-posts/${encodeURIComponent(id)}/insights${buildQs(opts as Record<string, unknown>)}`),
  getInsightsLeaderboard: (opts: { window?: string; platform?: string; limit?: number } = {}) => crmFetch(`/social-posts/insights/leaderboard${buildQs(opts as Record<string, unknown>)}`),
  getInsightsListings: (opts: { window?: string; platform?: string; limit?: number } = {}) => crmFetch(`/social-posts/insights/listings${buildQs(opts as Record<string, unknown>)}`),
  getInsightsHashtags: (opts: { window?: string; limit?: number; minPosts?: number } = {}) => crmFetch(`/social-posts/insights/hashtags${buildQs(opts as Record<string, unknown>)}`),
  getInsightsTiming: (opts: { window?: string; platform?: string } = {}) => crmFetch(`/social-posts/insights/timing${buildQs(opts as Record<string, unknown>)}`),
};

// ── vListingsApi ──────────────────────────────────────────────────────
export const vListingsApi = {
  list: async (filters: Record<string, unknown> = {}) => { const raw = await crmFetch(`/listings${buildQs(filters)}`); return { data: unwrapList(raw), total: (raw as { total?: number })?.total ?? 0, page: (raw as { page?: number })?.page, limit: (raw as { limit?: number })?.limit }; },
  get: (id: string) => crmFetch(`/listings/${encodeURIComponent(id)}`),
};

// ── vPortfolioApi ─────────────────────────────────────────────────────
export interface PortfolioUser { idUser: number; idClient: number; idWebsite: number; [k: string]: unknown; }
export interface SavedEntry { id: number; idUser: number; entryType: "Listing" | "Search"; callString: string; status?: string; criteria?: Record<string, unknown>; [k: string]: unknown; }
export const vPortfolioApi = {
  base: PORTFOLIO_BASE,
  get: (path: string, params?: Record<string, unknown>) => portfolioFetch(path + buildQs(params)),
  post: (path: string, body?: unknown) => portfolioFetch(path, { method: "POST", body: JSON.stringify(body ?? {}) }),
  patch: (path: string, body?: unknown) => portfolioFetch(path, { method: "PATCH", body: JSON.stringify(body ?? {}) }),
  delete: (path: string) => portfolioFetch(path, { method: "DELETE" }),
  health: () => portfolioFetch("/health"),
  getPortfolioUserByContact: (contactId: string) => portfolioFetch(`/portfolio-users/by-contact/${contactId}`),
  listAccountsForAgent: () => portfolioFetch("/accounts/by-agent"),
  getAccountsByAgent:   () => portfolioFetch("/accounts/by-agent"),
  getAccountMembers:    (accountId: string) => portfolioFetch(`/accounts/${accountId}/members`),
  listSavedSearches: (idUser: number, opts?: { includeArchived?: boolean }) => portfolioFetch("/saved-entries" + buildQs({ idUser, entryType: "Search", includeArchived: opts?.includeArchived ? true : undefined })),
  createSavedSearch: (idUser: number, name: string, criteria: unknown, alertFrequency?: string) => portfolioFetch("/saved-entries", { method: "POST", body: JSON.stringify({ idUser, entryType: "Search", callString: name, criteria, isAlert: (alertFrequency || "off") !== "off", alertType: 0 }) }),
  updateSavedSearch: (id: number, patch: unknown) => portfolioFetch(`/saved-entries/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteSavedSearch: (id: number) => portfolioFetch(`/saved-entries/${id}`, { method: "DELETE" }),
  listSavedListings: (idUser: number, status?: string) => portfolioFetch("/saved-entries" + buildQs({ idUser, entryType: "Listing", status })),
  suggestListing: (idUser: number, listingId: string, notes?: string) => portfolioFetch("/saved-entries", { method: "POST", body: JSON.stringify({ idUser, entryType: "Listing", callString: listingId, status: "Suggested", notes: notes || undefined }) }),
  setListingStatus: (id: number, status: string) => portfolioFetch(`/saved-entries/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  deleteSavedListing: (id: number) => portfolioFetch(`/saved-entries/${id}`, { method: "DELETE" }),
  listMessages: (idUser: number, listingId?: string) => portfolioFetch("/messages" + buildQs({ idUser, listingId })),
  sendMessage: (idUser: number, listingId: string | null, body: string) => portfolioFetch("/messages", { method: "POST", body: JSON.stringify({ idUser, listingId, body }) }),
  markMessageRead: (id: string) => portfolioFetch(`/messages/${id}/read`, { method: "PATCH" }),
  listNotifications: (unread?: boolean) => portfolioFetch("/notifications" + buildQs({ unread: unread ? true : undefined })),
  notificationsUnreadCount: () => portfolioFetch("/notifications/unread-count"),
  markNotificationRead: (id: string) => portfolioFetch(`/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () => portfolioFetch("/notifications/mark-all-read", { method: "POST" }),
};

// ── vWebsiteStudioApi ─────────────────────────────────────────────────
// All calls hit the .NET API at /api/website-studio/* and /api/agent-website/*

export interface WsEnvelope<T> { status: boolean; data: T; message?: string }

export interface BrokerPublishStatus {
  publishEnabled: boolean; purchaseEnabled: boolean; launchEnabled: boolean;
  lastPublishDate: string | null; lastLaunchDate: string | null;
}
export interface AgentActivationStatus { isActive: boolean; isTeam: boolean; dateDeactivated: string | null }
export interface AgentWebsiteConfig { defaultPayLoad: string | null; agentWebsiteUrl: string | null; gtsAgentId: string | null }

export const vWebsiteStudioApi = {
  // ── Broker ──────────────────────────────────────────────────────────
  getBrokerPublishStatus: () =>
    dotnetFetch("/api/website-studio/broker/publish/status") as Promise<WsEnvelope<BrokerPublishStatus>>,
  recordBrokerPublish: () =>
    dotnetFetch("/api/website-studio/broker/publish/publish", { method: "POST" }),
  recordBrokerLaunch: () =>
    dotnetFetch("/api/website-studio/broker/publish/launch", { method: "POST" }),
  getBrokerLaunchInfo: () =>
    dotnetFetch("/api/website-studio/broker/publish/launch-info") as Promise<WsEnvelope<{ agentCount: number; mlsCount: number }>>,
  getBrokerTrial: () =>
    dotnetFetch("/api/website-studio/broker/publish/trial") as Promise<WsEnvelope<unknown>>,

  // ── Broker Phase 2: Style, Settings ─────────────────────────────────
  getBrokerHomepageTemplates: () =>
    dotnetFetch("/api/website-studio/broker/homepage-templates") as Promise<WsEnvelope<any>>,
  saveBrokerHomepageTemplate: (payload: {
    title?: string; primaryColor: string; secondaryColor: string; tertiaryColor: string; accentColor: string;
    primaryFont: string; secondaryFont: string; sections?: string; previewImage?: string; userTheme?: boolean;
  }, templateId: number) =>
    dotnetFetch(`/api/website-studio/broker/homepage-templates/${templateId}`, { method: "PUT", body: JSON.stringify(payload) }) as Promise<WsEnvelope<any>>,
  getBrokerSeo: () =>
    dotnetFetch("/api/website-studio/broker/seo") as Promise<WsEnvelope<any>>,
  saveBrokerSeo: (seo: Record<string, string>) =>
    dotnetFetch("/api/website-studio/broker/seo", { method: "PUT", body: JSON.stringify(seo) }) as Promise<WsEnvelope<any>>,
  getBrokerGoogle: () =>
    dotnetFetch("/api/website-studio/broker/google") as Promise<WsEnvelope<any>>,
  saveBrokerGoogle: (google: { googleAnalyticsTagId: string; googleTagManagerId: string; googleMapsAPIKey: string }) =>
    dotnetFetch("/api/website-studio/broker/google", { method: "PUT", body: JSON.stringify(google) }) as Promise<WsEnvelope<any>>,
  getBrokerDomain: () =>
    dotnetFetch("/api/website-studio/broker/domain") as Promise<WsEnvelope<any>>,
  saveBrokerDomain: (domain: { domainName: string }) =>
    dotnetFetch("/api/website-studio/broker/domain", { method: "PUT", body: JSON.stringify(domain) }) as Promise<WsEnvelope<any>>,
  getBrokerSslStatus: () =>
    dotnetFetch("/api/website-studio/broker/ssl/status") as Promise<WsEnvelope<any>>,
  getBrokerStyleSection: () =>
    dotnetFetch("/api/website-studio/broker/style-section") as Promise<WsEnvelope<any>>,
  saveBrokerStyleSection: (styleSectionJson: string) =>
    dotnetFetch("/api/website-studio/broker/style-section", { method: "PUT", body: JSON.stringify({ styleSectionJson }) }) as Promise<WsEnvelope<any>>,
  getBrokerHomepageTemplateById: (templateId: number) =>
    dotnetFetch(`/api/website-studio/broker/homepage-templates/${templateId}`) as Promise<WsEnvelope<any>>,
  createBrokerHomepageTemplate: (payload: {
    title?: string; primaryColor: string; secondaryColor: string; tertiaryColor: string; accentColor: string;
    primaryFont: string; secondaryFont: string; sections?: string; previewImage?: string; userTheme?: boolean;
  }) =>
    dotnetFetch("/api/website-studio/broker/homepage-templates", { method: "POST", body: JSON.stringify(payload) }) as Promise<WsEnvelope<any>>,
  activateBrokerHomepageTemplate: (templateId: number) =>
    dotnetFetch(`/api/website-studio/broker/homepage-templates/${templateId}/activate`, { method: "POST" }) as Promise<WsEnvelope<any>>,
  deleteBrokerHomepageTemplate: (templateId: number) =>
    dotnetFetch(`/api/website-studio/broker/homepage-templates/${templateId}`, { method: "DELETE" }) as Promise<WsEnvelope<any>>,

  // ── Agent ───────────────────────────────────────────────────────────
  getAgentConfig: () =>
    dotnetFetch("/api/agent-website/config") as Promise<WsEnvelope<AgentWebsiteConfig>>,
  getAgentActivation: () =>
    dotnetFetch("/api/agent-website/activation") as Promise<WsEnvelope<AgentActivationStatus>>,
  getAgentPublishStatus: () =>
    dotnetFetch("/api/agent-website/publish/status") as Promise<WsEnvelope<{ saveEnabled: boolean; publishEnabled: boolean; lastPublishDate: string | null }>>,
  recordAgentPublish: () =>
    dotnetFetch("/api/agent-website/publish", { method: "POST" }),
  getAgentPlan: () =>
    dotnetFetch("/api/agent-website/plan") as Promise<WsEnvelope<{ isActive: boolean; subscriptionId: string | null; planName: string | null }>>,
};

// Window globals for legacy components
if (typeof window !== "undefined") {
  (window as any).vApi = vApi;
  (window as any).vSocialApi = vSocialApi;
  (window as any).vListingsApi = vListingsApi;
  (window as any).vPortfolioApi = vPortfolioApi;
  (window as any).vDotnetApi = vDotnetApi;
  (window as any).vWebsiteStudioApi = vWebsiteStudioApi;
}
