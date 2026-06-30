# Velocity CRM — Migration Handoff Brief
**For: Mike's Claude, Alex's Claude**
**Date: 2026-06-10**
**From: Jeya (DB / Backend)**

---

## What changed and why

We completed the full migration of `crm.react.velocity` from a **Vite + React** app into a **single Next.js 14 App Router** application. The goal was to eliminate the dual-app split (Vite for newer modules, Next.js for older ones) that forced a second login and made deployment complex.

The app is now a single codebase at `/home/jeyam/velocity-react-app` on staging, served entirely by the `velocity-react` systemd service (port 4000), routed through nginx.

---

## Hard constraints — do not break these

1. **Dashboard, Contacts, Marketing** — zero visual changes, zero pixel movement. These three modules are locked. Adding new functionality is fine; touching styles, layout, or colors is not.
2. **Single auth system** — NextAuth v4 → our `/api/auth/login` (.NET Core API). No FedAuth, no legacy MSSQL session cookies, no localStorage auth bridges.
3. **No legacy backend calls** — `crm-dev.gabriels.net`, `*.ashx` handlers, `CRM_BE_ENDPOINT` env var are all removed. Only allowed backends: our PostgreSQL (via .NET API), our Fastify API, Staging Admin API (`admin-api-stg.gabriels.net`).

---

## Repository structure

```
H:\CRM\Velocity\legacy_react_app\          ← Next.js 14 app (the live codebase)
  app/                                      ← App Router pages
    dashboard/                              ← LOCKED — do not touch
    contacts/                               ← LOCKED — do not touch
    marketing/                              ← LOCKED — do not touch
    agentmanager/page.tsx                   ← Migrated
    officemanager/page.tsx                  ← Migrated
    teamsmanager/page.tsx                   ← Migrated
    mlsintegration/page.tsx                 ← Migrated
    myaccount/page.tsx                      ← Migrated
    mylistingmanagernew/                    ← Listings (ES-backed, see below)
    enterlisting/                           ← Enter/Edit listing form
    inactivelistingmanager/                 ← Inactive listings view
    api/                                    ← Next.js API routes
      auth/[...nextauth]/                   ← NextAuth — do not modify
      agentmanager/, officemanager/, ...    ← Proxy routes to admin API
  components/
    ui/index.tsx                            ← VComponent design system (see below)
    agentmanager/AgentManagerPage.tsx       ← Migrated page components
    officemanager/OfficeManagerPage.tsx
    teamsmanager/TeamsManagerPage.tsx
    mlsintegration/MlsIntegrationPage.tsx
    account/AccountPage.tsx
    crm/SessionSync.tsx                     ← Bridges NextAuth → Zustand
  store/
    crm-auth.ts                             ← Zustand auth store
  lib/crm/client.ts                         ← All API client exports
  tailwind.config.js                        ← CRM design tokens
```

---

## Auth flow

```
User logs in → NextAuth credentials → POST /api/auth/login (.NET Core)
→ JWT returned → stored in NextAuth session as session.user.token
→ SessionSync.tsx syncs → Zustand crm-auth store (getToken())
→ lib/crm/client.ts uses Bearer token for all API calls
```

**Session user shape** (TypeScript — `session.user as any`):
```typescript
{ id, name, email, token, orgId, role }
```

**Redux store** is still used for legacy permission-gated nav items:
```typescript
store.dispatch(setUser({ id, name, email, token, orgId, role }))
store.dispatch(setUserContext({ Permissions: [...], Roles: [] }))
store.dispatch(setUserDetail({ user: { Name, Email, IdWebsite: 529 } }))
```
This happens automatically in `providers.tsx` — no manual Redux dispatch needed in new code.

---

## Design system — how to write new UI

All new modules use the VComponent library in [components/ui/index.tsx](../../../Velocity/legacy_react_app/components/ui/index.tsx).

### Available components
| Component | Usage |
|-----------|-------|
| `VButton` | Primary actions. variants: `primary` `ghost` `danger` `success`. sizes: `sm` `md` `lg` |
| `VInput` | Text inputs with label |
| `VSelect` | Select dropdowns |
| `VCard` / `VCardHeader` | Container cards |
| `VBadge` | Status chips. variants: `success` `danger` `warning` `default` |
| `VSpinner` | Loading indicator |
| `VTable` / `VTableRow` | Data tables |
| `VModal` | Dialog modals with `open`, `onClose`, `title`, `footer` |
| `VSearchInput` | Search bar with icon |
| `VPageHeader` | Page title + optional `actions` slot |
| `VEmpty` | Empty state placeholder |
| `VPagination` | Page nav |

### Tailwind design tokens
```javascript
// Use these — never hardcode hex values in new modules
crm.primary      // #5a52e0  (brand purple)
crm.gold         // #FFCC33  (brand gold)
crm.header       // #eef1f6  (toolbar / header bg)
crm.border       // #d5d9e2  (all borders)
crm.text         // #334155  (body text)
crm.sub          // #94a3b8  (secondary text)
crm.name         // #1e293b  (names / bold labels)
crm.danger       // #ef4444
crm.success      // #22c55e
crm.warning      // #f59e0b
```

### Pattern for a new page
```tsx
// app/mymodule/page.tsx
import { Metadata } from "next";
import MyModulePage from "@/components/mymodule/MyModulePage";
export const metadata: Metadata = { title: "My Module" };
export default function MyModuleRoute() { return <MyModulePage />; }

// components/mymodule/MyModulePage.tsx
"use client";
import { VButton, VPageHeader, VTable, VTableRow, VSpinner } from "@/components/ui";
export default function MyModulePage() {
  // fetch via lib/crm/client.ts — vDotnetApi or vSocialApi
}
```

---

## API clients — how to call backends

All exports are from `lib/crm/client.ts`:

```typescript
import { vDotnetApi, vSocialApi, vPortfolioApi, vApi, vListingsApi } from "@/lib/crm/client";

// .NET Core API (port 5225) — all CRUD, auth, listings
vDotnetApi.get("/api/listings?page=1")
vDotnetApi.post("/api/listings", { ... })

// Fastify social/real-time API
vSocialApi.get("/api/social/posts")

// Portfolio API (port 3001)
vPortfolioApi.get("/api/portfolio/contacts")

// Admin API (no auth needed, calls admin-api-stg.gabriels.net)
// Use Next.js API routes in app/api/ — they proxy to admin API
fetch("/api/agentmanager/getAgentsBySearch", { method: "POST", body: ... })
```

Bearer token is attached automatically via the Zustand `getToken()` store — no manual auth headers needed.

---

## Listings module (ES-backed)

The listings module reads from Elasticsearch via our .NET API:

- **GET** `/api/listings` — paginated list with filters (ES)
- **GET** `/api/listings/{id}` — single listing detail (ES)
- CRUD endpoints pending in .NET API (Phase 2)

Page: [app/mylistingmanagernew/page.tsx](../../../Velocity/legacy_react_app/app/mylistingmanagernew/page.tsx)

---

## Modules pending backend wiring

These page components exist and render correctly but their data is currently loaded client-side from the admin API (`admin-api-stg.gabriels.net`). They work on staging today:

| Module | API route pattern |
|--------|------------------|
| Agent Manager | `/api/agentmanager/*` |
| Office Manager | `/api/officemanager/*` |
| Teams Manager | `/api/teamsmanager/*` |
| MLS Integration | `/api/mlsintegration/*` |

These admin API routes will eventually move to our .NET Core API. For now they call the staging admin API (no auth required).

---

## What Mike should know

- Your PR work on the `main` / `feature` branch is **not affected** by this migration. Once you're ready to rebase, the new codebase is in `legacy_react_app/` (the Next.js app). All the portfolio, contact, and social components you've been building slot in as new route entries.
- The `vPortfolioApi` client is already wired and pointing at the portfolio microservice on staging.
- The `SessionSync` component automatically syncs your JWT into Zustand — no change needed to how you read auth state.
- Design: Dashboard, Contacts, Marketing are pixel-locked. For any new module you build, use the VComponent library + `crm.*` Tailwind tokens.

---

## What Alex should know

- The listings and portfolio data models from the legacy platform have been replicated in our PostgreSQL (portfolio schema). The ES index already has 1549+ listings from the legacy feed.
- The `GET /api/listings` endpoint is live and returning data. Detail view at `GET /api/listings/{id}`.
- Contact detail page tabs (Listings, Portfolio) — the backend spec from [docs/team/from-alex/listings-portfolio-tabs-backend-spec.md](from-alex/listings-portfolio-tabs-backend-spec.md) is the source of truth. We have not changed the AppUser/AppUser_Contexts/Roles schema.
- Portfolio contacts = `portfolio.contact` table (separate from CRM contacts). The seed data is applied on staging.

---

## Deployment

```bash
# Server: 172.18.56.46 (jeyam / Jey@m@2026)
# App directory: ~/velocity-react-app/
# Service: velocity-react (systemd, port 4000)
# nginx routes all traffic → port 4000

# Deploy a change:
cd ~/velocity-react-app
git pull
yarn build
sudo systemctl restart velocity-react
```

---

## Still in progress / known stubs

| Item | Status |
|------|--------|
| Enter Listing form (full CRUD) | Options loaded client-side pending .NET endpoint |
| Inactive Listing Manager | Data fetch pending .NET endpoint |
| Subscription / Stripe | Stubbed — Stripe not migrated |
| Support Service | Stubbed — ticketing system pending |
| Contact detail — Listings tab | Blocked on Alex's backend spec |
| Contact detail — Portfolio tab | Blocked on Alex's backend spec |
| Live Chat / Lead Capture | Not started — Phase 3 |
