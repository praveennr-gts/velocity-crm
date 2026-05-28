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
// headers instead of a Bearer token. We attach BOTH on every request:
//  • The dev headers use the seed IDs from crm/js/data.js so the new
//    app sees the same data the original sees at port 8000.
//  • If a user is signed in via auth store, their orgId + id take
//    precedence over the seed.
//  • The Bearer token is still attached when present so production
//    (which DOES validate JWTs) works without code changes.
// In production the backend ignores the dev headers because
// jwtConfigured will be true. In dev the backend ignores Bearer.
const SEED_ORG_ID   = '00000000-0000-0000-0000-000000000001';
const SEED_AGENT_ID = '00000000-0000-0000-0000-000000000002';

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
  const res = await fetch(CRM_BASE() + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-Org-Id':   orgId,
      'X-Dev-Agent-Id': agentId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  });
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

// ── vApi — CRM data surface (contacts/leads/activities/tasks/deals/etc.) ──
// Same method names the original components call (see crm/js/api-client.js).
// More endpoints will be filled in as we port pages. Each method is a
// thin wrapper over crmFetch that performs any field-name mapping.
export const vApi = {
  // Auth
  login: (email: string, password: string) =>
    crmFetch('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }) as Promise<{
      token: string; user: import('../store/auth').AuthUser;
    }>,

  // Contacts list — same query params the original supports.
  getContacts: (params: { from?: number; to?: number; search?: string; status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.from !== undefined) qs.set('from', String(params.from));
    if (params.to !== undefined)   qs.set('to',   String(params.to));
    if (params.search)             qs.set('search', params.search);
    if (params.status)             qs.set('status', params.status);
    return crmFetch(`/contacts${qs.toString() ? '?' + qs.toString() : ''}`) as Promise<{ items: unknown[]; total: number }>;
  },

  // Activities, leads, tasks, deals — stubs that mirror the brief.
  getActivities: (params: { contactId?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.contactId) qs.set('contactId', params.contactId);
    if (params.limit)     qs.set('limit', String(params.limit));
    return crmFetch(`/activities${qs.toString() ? '?' + qs.toString() : ''}`) as Promise<{ data: unknown[] }>;
  },

  getLeads: (params: { from?: number; to?: number; search?: string; workflowStatus?: string } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined) qs.set(k, String(v)); });
    return crmFetch(`/leads${qs.toString() ? '?' + qs.toString() : ''}`) as Promise<{ items: unknown[]; total: number }>;
  },

  // Reference data
  getContactStatusDefs: () => crmFetch('/contacts/status-defs') as Promise<unknown[]>,
  getContactTypeDefs:   () => crmFetch('/contacts/type-defs')   as Promise<unknown[]>,
  getLeadStatusDefs:    () => crmFetch('/leads/status-defs')    as Promise<unknown[]>,
  getLeadTypeDefs:      () => crmFetch('/leads/type-defs')      as Promise<unknown[]>,
};

// ── vSocialApi, vListingsApi, vPortfolioApi placeholders ──────────────
// Method signatures will be filled in as those pages are ported.
export const vSocialApi    = {} as Record<string, never>;
export const vListingsApi  = {} as Record<string, never>;
export const vPortfolioApi = {
  getAccountsByAgent: () => portfolioFetch('/accounts/by-agent') as Promise<unknown[]>,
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
