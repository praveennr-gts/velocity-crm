# Velocity CRM — Backend Brief for Mike's Claude

> Feed this entire document to your Claude at the start of a session.
> It covers the full backend architecture, API conventions, auth flow,
> data ownership, and the PR notes template you must generate on every PR.

---

## Section 1: Architecture Overview

### Three-service model

```
Browser
  │
  ▼
nginx (port 80 — velocity.gabriels.net)
  │
  ├── /api/auth/*       ──────────►  .NET API   (port 5100)  ← JWT issuance + auth
  ├── /dotnet-api/*     ──────────►  .NET API   (port 5100)  ← listings (ES), tasks, deals, notes, email, campaigns
  │
  ├── /api/contacts/*   ──────────►  Fastify    (port 3000)  ← contact CRUD + recycle bin
  ├── /api/activities/* ──────────►  Fastify    (port 3000)  ← activity log
  ├── /api/people/*     ──────────►  Fastify    (port 3000)  ← sub-person reads + restore
  ├── /api/social/*     ──────────►  Fastify    (port 3000)  ← social publishing
  ├── /api/sync/*       ──────────►  Fastify    (port 3000)  ← Google/Outlook sync
  ├── /api/events       ──────────►  Fastify    (port 3000)  ← SSE stream
  └── /api/*            ──────────►  Fastify    (port 3000)  ← everything else
```

**Key nginx rule:** The general `location /api/` block proxies to Fastify.
Any new endpoint that must go to .NET needs either a new `^~` prefix block
in `/etc/nginx/conf.d/velocity-domain.conf` (placed BEFORE `/api/`) OR a path
under `/dotnet-api/`.

### nginx routing table (in match priority order)

| nginx block | Method restriction | Proxies to | Path rewrite |
|---|---|---|---|
| `= /api/events` | — | Fastify :3000/events | strips `/api` |
| `= /api/auth/login` | — | Fastify :3000/auth/login | strips `/api` |
| `/api/auth/` | — | .NET :5100/api/auth/ | keeps `/api/auth/` |
| `/dotnet-api/` | — | .NET :5100/ | strips `/dotnet-api` |
| `/api/` | — | Fastify :3000/ | strips `/api` |
| `/` | — | Static files | SPA fallback |

### Three frontend fetch clients

The frontend is **Next.js 19 + TypeScript + TanStack** at `velocity-nextjs/`.
Client modules live in `velocity-nextjs/lib/crm/`.

| Client | File | Dev default | Prod base URL |
|---|---|---|---|
| `vApi` (Fastify) | `velocity-nextjs/lib/crm/client.ts` | `http://172.18.56.46:3000` (SSH-tunnelled) | `/api` |
| `vDotnetApi` (.NET) | same file | `http://172.18.56.46:5100` (SSH-tunnelled) | `/dotnet-api` |
| `vPortfolioApi` | same file | `http://172.18.56.46:3001` (SSH-tunnelled) | `/portfolio-api` |

Mike's `.env.local` for frontend-only dev (points all APIs at staging via SSH tunnel):
```
NEXT_PUBLIC_API_URL=http://localhost:13000
NEXT_PUBLIC_DOTNET_API_URL=http://localhost:5100
NEXT_PUBLIC_PORTFOLIO_API_URL=http://localhost:13001
```

### Data layer

- **Single PostgreSQL DB** (`velocity` on `localhost:5432`)
- Both .NET (Dapper) and Fastify (Drizzle ORM) read/write the **same physical tables**
- .NET **owns** schema migrations — `MigrationRunner.cs` applies SQL files from `dotnet-api/src/VelocityCRM.Data/Migrations/`

### ⚠️ Elasticsearch — CRITICAL: what uses it and what does NOT

**Contacts → PostgreSQL only. ES is NOT used for contacts.**

| Feature | Data source | ES involved? |
|---|---|---|
| `GET /api/contacts` | PostgreSQL via .NET | ❌ NO |
| `GET /api/contacts/:id` | PostgreSQL via .NET | ❌ NO |
| `PATCH /api/contacts/:id` | PostgreSQL via .NET | ❌ NO |
| `GET /api/contacts/lookup/sources` | PostgreSQL distinct query | ❌ NO |
| `GET /api/contacts/lookup/tags` | PostgreSQL distinct query | ❌ NO |
| `GET /api/people` | PostgreSQL via Fastify | ❌ NO |
| `GET /api/activities` | PostgreSQL via Fastify | ❌ NO |
| `GET /api/listings` | **Elasticsearch** (`aws-smes-affinity-prod.gabriels.net`) | ✅ YES |

**`agents.external_id` is NOT used for contact queries.** Contacts are scoped by `agents.id` (UUID) and `organizations.id` (UUID) directly in PostgreSQL. The legacy ES `idAgent` filter no longer applies to contacts.

**ES is only used for Listings** (Phase 2). The ES host is `http://aws-smes-affinity-prod.gabriels.net` — accessible from the staging server only (hostname added to `/etc/hosts` on 172.18.56.46: `172.22.13.92`). ES_URL at `http://172.18.1.63:9200` is the contacts ES (legacy, development only) — do not reference it for any new feature.

**When reviewing a PR:** if you see any contact endpoint referencing ES, `getAgentExternalId`, `ES_CONTACTS_INDEX`, or `esSearch/esGet` — flag it. Those patterns are legacy and should not appear in new contact code.

---

## Section 1b: Listings Module — Deep Dive

The listings module is the first full ES-backed feature in Velocity CRM. Misunderstanding the data shape causes subtle frontend bugs. Read this before touching any listing page.

### Data flow

```
Frontend
  │  vDotnetApi.getListings({ view, keyword, from, to })
  ▼
POST /dotnet-api/api/listings
  │  nginx strips /dotnet-api → .NET :5100
  ▼
ListingsController
  │  1. Reads agent's account_hierarchy + org's es_url + es_listings_alias from PostgreSQL
  │  2. Calls ListingsSearchService (raw HTTP — no ES SDK)
  ▼
Elasticsearch 7.10.2
  aws-smes-affinity-prod.gabriels.net
  alias: listings-website-christies-170-*
  ▼
{ hits: { total, hits: [{ _id, _source }] } }
  ▼
.NET maps EsListingSource → ListingDocument → JSON response
  ▼
{ items: ListingDocument[], total, from }
```

### Account hierarchy and ES filtering

- **`agents.account_hierarchy`** in PostgreSQL: `170/165/2/169/82268/82278`
- **ES `account` field** on each listing document: same format full path string
- `170` = root (franchisor), `82278` = leaf (individual agent legacy ID)

| View | ES filter |
|---|---|
| `mine` | `term: { account: "82278" }` — exact leaf match |
| `company` | `prefix: { account: "170/" }` — all under root |
| `sold` | account term + `term meta_marketStatus: "Sold"` |
| `mls` | prefix + `term meta_dataSourceType: "Local MLS Listings"` |
| `contract` | account term + `terms meta_marketStatus: ["Under Contract","Contract Pending"]` |
| `offline` | prefix on separate offline alias |

### Critical ES field gotchas

**1. Wildcard aliases do NOT support direct document GET.**
`GET /alias-*/_doc/:id` fails. Always use `_search` with `ids` query:
```json
{ "size": 1, "query": { "ids": { "values": ["529-l-82278-f1002538879"] } } }
```

**2. Multi-language address fields are objects, not strings.**
`city`, `state`, `country`, `streetDisplay` are `{ "eng": "...", "spa": "..." }`.
In .NET: deserialized to `Dictionary<string, string>` and passed through `Lang(d)` helper.
In the API JSON response these are already resolved to plain strings.

**3. `media.photos` in the API response is `string[]` (plain URLs), NOT `{url}[]`.**
```typescript
// CORRECT — photos is string[] in the JSON response
const media = listing.media as { thumbnail?: string; photos?: string[]; virtualTour?: string }
const photos: string[] = media?.photos ?? []
// img src:
<img src={photos[i]} />

// WRONG — will silently show nothing
const photos = (media?.photos as {url: string}[]).map(p => p.url)
```
The `{url: string}` shape is internal to the .NET `EsPhoto` DTO and is unwrapped before the API returns data.

**4. ES `account` vs `agents[].id` — different ID systems.**
ES `account` = `82278` (legacy numeric).
ES `agents[].id` = `529-a-me318919` (a different legacy format).
PostgreSQL `agents.id` = UUID.
These three are NOT interchangeable. Use `account` for listing ownership queries.

**5. ES dates are strings with timezone offsets.**
`meta.date.added` = `"2025-03-07 13:00:00 -0400"`. Parse with `DateTimeOffset.TryParse` → `.UtcDateTime`.

### CRM annotation tables (PostgreSQL, not ES)

Showings, notes, expenses, instructions are stored in PostgreSQL. The ES document is read-only.

| Table | Endpoint | Methods |
|---|---|---|
| `listing_showings` | `/dotnet-api/api/listing-crm/:id/showings` | GET / POST / PATCH / DELETE |
| `listing_notes` | `/dotnet-api/api/listing-crm/:id/notes` | GET / POST / PATCH / DELETE |
| `listing_expenses` | `/dotnet-api/api/listing-crm/:id/expenses` | GET / POST / DELETE |
| `listing_instructions` | `/dotnet-api/api/listing-crm/:id/instructions` | GET / PUT (upsert) |

All four tables use `listing_id TEXT` as the foreign key — the ES `_id` string (e.g. `529-l-82278-f1002538879`). No integer or UUID FK.

---

## Section 2: Authentication Flow

### Login → token → API calls

```
1. Browser  →  POST /api/auth/login  →  Fastify (port 3000)
              { email, password }
              ← { token: "<HS256 JWT>", user: { id, orgId, name, email, role, permissions: string[] } }

2. Browser stores token in Zustand auth store (persisted to localStorage)

3. Every API call attaches:
   Authorization: Bearer <token>

4. .NET validates JWT:
   - Algorithm:        HS256
   - Secret:           shared with Fastify (env Jwt__Secret)
   - Issuer:           "velocity-crm"
   - Audience:         "velocity-crm"
   - sub claim:        appUser UUID (Guid)
   - org_id claim:     org UUID — always present; for agents = their broker's org; for standalone BWS agents = GTS root org (idWebsite=815)
   - user_type claim:  "broker" | "agent" — from app_user_contexts.user_type for the active default context (migration 0040 / CLM-19766)
   - role claim:       owner | admin | manager | agent
   - permissions:      string[] — kebab-case permission keys for the user's role
                       (e.g. ["manage-mls-action-button"]) — loaded from
                       role_permissions JOIN permissions on every login/refresh

5. 401 from any backend → Zustand logout() → redirect to /login
   Access token lifetime: 15 min. Refresh token: 30 days (POST /dotnet-api/api/auth/refresh).
```

### user_type — endpoint scope dispatch

With both `user_type` and `org_id` always in the JWT, endpoint scope logic is:

```
user_type == "broker"  →  scope by org_id only        (data for the whole brokerage)
user_type == "agent"   →  scope by org_id + sub claim  (data for this agent only)
```

Never infer user type from claim presence or org_id value — always read `user_type` directly.

### Permission checks (frontend)

Permissions are embedded in the JWT — no separate API call needed.

```typescript
// One-off check (outside React)
import { hasPermission } from '@/store/crm-auth'
hasPermission('manage-mls-action-button')  // → boolean

// React hook (reactive, re-renders on auth change)
import { useHasPermission } from '@/store/crm-auth'
const canManageMls = useHasPermission('manage-mls-action-button')
```

Permission keys are defined in the `public.permissions` table (migration 0033).
Role→permission mappings are in `public.role_permissions` (migration 0034).
**Never hardcode role strings** (`user.role === 'admin'`) to gate UI — use `useHasPermission()`.

### Permission checks (.NET)

```csharp
[RequirePermission("manage-mls-action-button")]
public IActionResult SomeEndpoint() { ... }
```

`RequirePermissionAttribute` reads the `permissions` JWT claim array.
`PermissionRepository.GetKeysByRoleAsync(role)` is what populates the claim at token issue time.

### Dev mode bypass (Fastify only — NOT .NET in production)

When `import.meta.env.DEV === true` (Vite dev server), the frontend also sends:
```
X-Dev-Org-Id:   5c274a55-c486-4427-91f8-10daefce9021
X-Dev-Agent-Id: 41b102b3-2799-42af-9661-963dbc5d8108
```
Fastify's dev middleware accepts these as a substitute for JWT.
**.NET in Production ignores these headers** — JWT required.

### Known risks to be aware of
- Swagger UI is publicly accessible at `/swagger` on .NET (no auth gate)
- nginx does not strip `X-Dev-*` headers before forwarding to .NET

---

## Section 3: API Conventions

### Response envelopes

Both backends return data but in different shapes. The frontend's `unwrapList()`
handles all of them:

| Backend | Typical list shape | Single item |
|---|---|---|
| .NET (Paged) | `{ items: [...], total, from, to }` | plain object |
| Fastify | `{ data: [...] }` or bare `[...]` | plain object |
| `unwrapList()` handles | `Array`, `{items}`, `{data}` | — |

Always return `{ items, total }` from .NET list endpoints. Always return `{ data }` from Fastify list endpoints.

### Field naming rules

| Frontend field | Wire field (API) | Notes |
|---|---|---|
| `c.tags` | `tagLabels` | `contactToApi()` maps this |
| `c.groups` | `groupLabels` | `contactToApi()` maps this |
| `a.cid` | `contactId` | `activityToApi()` maps this |
| `a.t` | `type` | `activityToApi()` maps this |
| `a.sub` | `subtype` | `activityToApi()` maps this |
| `a.m` | `message` | `activityToApi()` maps this |
| `a.l` | `location` | `activityToApi()` maps this |
| `displayAs: 'individual'` | `displayAs: 'person'` | `contactToApi()` maps this |
| `status: 'None'` | `status: ''` | `contactToApi()` maps this |
| `contactId` | `string` (not Guid) | migration 0021 changed all FK columns to TEXT |

All JSON is **camelCase** from both backends. .NET uses `System.Text.Json`
default camelCase policy. Fastify uses Drizzle camelCase column mapping.

### DateOnly and Dapper

.NET models use `DateOnly?` for `birthday`, `addedDate`, `lastContact`.
Dapper does not support `DateOnly` natively. **Custom handlers are registered
in `Program.cs`** (`DateOnlyHandler` and `NullableDateOnlyHandler`).
Any new model that adds `DateOnly` fields automatically benefits from these.
Do NOT use raw `DateTime` for date-only fields — use `DateOnly`.

### Error codes

| Code | Meaning | Action |
|---|---|---|
| 400 | Validation failed (Zod/model binding) | Fix request body |
| 401 | Auth failed or expired | Frontend auto-logs out |
| 404 | Resource not found | Expected — handle gracefully |
| 405 | Wrong HTTP method | Check `[HttpPatch]` vs `[HttpPut]` in .NET |
| 500 | Unhandled server exception | Check service logs |

---

## Section 4: Data Ownership

### Who owns what

| Entity | Primary API | DB table(s) | Notes |
|---|---|---|---|
| Contacts (CRUD) | **Fastify** | `contacts` | `/api/contacts` → Fastify :3000 |
| Recycle Bin | **Fastify** | `contacts` (soft-delete) | `GET /contacts/trash`, restore, permanent-delete; `deleted_source` ('crm'/'provider') |
| People (sub-persons) | **Fastify** | `people` | Full CRUD including restore/permanent-delete for binned group members |
| Activities | **Fastify** | `activities` | Full CRUD via Fastify; UUID contact IDs supported |
| Tasks | **.NET** | `tasks` | `/dotnet-api/api/tasks` |
| Deals | **.NET** | `deals` | `/dotnet-api/api/deals` |
| Notes (contact) | **.NET** | `contact_notes` | `/dotnet-api/api/contacts/:id/notes` |
| Email outbox + signature | **.NET** | `public.email_outbox`, `app_user.email_signature` | `POST/GET /dotnet-api/api/email/send\|outbox`, `DELETE .../outbox/:id`, `GET/PUT .../signature` |
| Campaigns | **.NET** | campaign data via mailer | `/dotnet-api/api/contacts/:id/campaigns` |
| **Listings (search/detail)** | **.NET → Elasticsearch** | ES only (read-only) | `/dotnet-api/api/listings` — see Section 1b |
| **Listing showings** | **.NET** | `listing_showings` | `/dotnet-api/api/listing-crm/:id/showings` |
| **Listing notes** | **.NET** | `listing_notes` | `/dotnet-api/api/listing-crm/:id/notes` |
| **Listing expenses** | **.NET** | `listing_expenses` | `/dotnet-api/api/listing-crm/:id/expenses` |
| **Listing instructions** | **.NET** | `listing_instructions` | `/dotnet-api/api/listing-crm/:id/instructions` |
| Auth / JWT | **Fastify** (issue) + **.NET** (validate) | `auth.credentials`, `auth.refresh_tokens` | Shared secret; JWT includes `permissions` claim |
| **Permissions** | **.NET** (read) | `public.permissions`, `public.role_permissions` | Global reference tables; no org_id; populated at token issue via `PermissionRepository` |
| Social publishing | **Fastify** | `social_posts`, `social_accounts` | BullMQ async jobs |
| Sync (Google/Outlook) | **Fastify** | `dismissed_provider_contacts` | Complex stateful flow |
| Portfolio (saved listings) | **Portfolio API** (port 3001) | separate `portfolio` DB | `vPortfolioApi` client |
| **Website Studio (broker)** | **.NET** | MSSQL legacy + PostgreSQL `website_studio.*` | `/dotnet-api/api/website-studio/broker/` — homepage templates, settings, style, SEO, domain, carousel, navigation, custom pages, testimonials, press, footer, publish |
| **Agent Website** | **.NET** | MSSQL legacy + PostgreSQL `website_studio.*` | `/dotnet-api/api/agent-website/` — config, activation, plan, templates, carousel, publish |
| **Stripe / Payments** | **.NET** | Stripe API (external) | `/dotnet-api/api/stripe/` — subscriptions, checkout, portal, payment methods |

### Soft-delete pattern (contacts + people)

`contacts.deleted_at` is set on soft-delete. `contacts.deleted_source` ('crm' or 'provider') records the origin.
The 30-day purge cron (`crm/api/src/workers/trash-purge.ts`) hard-deletes overdue rows daily.
DB FK `onDelete: 'cascade'` on `people`, `contact_notes`, `activities` — no app-level cascade needed on permanent delete.

### Migration conventions

**Fastify (CRM schema):** `crm/db/migrations/0NNN_description.sql`
Applied manually by Jeya during deploy — not auto-applied. Always wrap in `BEGIN; ... COMMIT;`, use `IF NOT EXISTS`, insert into `schema_migrations` at the end.

**\.NET (auth / platform schema):** `dotnet-api/src/VelocityCRM.Data/Migrations/0NNN_description.sql`
Applied automatically on .NET startup via `MigrationRunner.cs`. Deploy script runs `--migrate-only` before starting the service. Same idempotency requirements.

---

## Section 5: PR Notes Template

### Where to store the notes

Every PR that triggers backend notes must create a file at:
```
docs/PR/<pr-number>.md
```

Examples: `docs/PR/12.md`, `docs/PR/13.md`

**Steps:**
1. Mike submits the PR on GitHub
2. Mike pastes the PR number + diff into his Claude
3. Claude generates the backend notes block (see template below)
4. Claude creates `docs/PR/<number>.md` with that content
5. Mike commits the file to the same PR branch and pushes

This keeps every PR's backend impact permanently version-controlled alongside
the code. Jeya can open `docs/PR/12.md` at any time to understand exactly
what PR 12 changed on the backend without reading the full diff.

Use the template in `docs/PR/_TEMPLATE.md` as the starting point.

---

### Instruction to Mike's Claude

**On every PR Mike submits that touches any of the following — API routes, DB schema, response shapes, auth, nginx config, field names — you MUST generate the block below in full. Fill every field. Never write "N/A" without a reason. Never abbreviate.**

Trigger conditions:
- Any change to `crm/api/src/routes/**`
- Any change to `crm/api/src/workers/**`
- Any change to `dotnet-api/src/**`
- Any change to `velocity-nextjs/lib/crm/client.ts`
- Any change to `velocity-nextjs/lib/crm/api.ts`
- Any change to `crm/db/migrations/**`
- Any change to `dotnet-api/src/VelocityCRM.Data/Migrations/**`
- Any change to `docs/velocity-domain.conf` or nginx config

---

```markdown
## Backend Notes

### API changes
<!-- List every new, modified, or removed endpoint -->
| Change | Method | Path | Service | Notes |
|--------|--------|------|---------|-------|
| Added   | GET  | /api/contacts/lookup/sources | .NET | Returns distinct sources from contacts table |
| ...     | ...  | ...  | ...     | ...  |

### Database changes
- **New tables/columns:** [describe or "none"]
- **Migration file:** [filename or "none"]
- **Migration is idempotent:** [yes/no — uses IF NOT EXISTS + ON CONFLICT]
- **Seed data impact:** [does this break existing test contacts/activities? describe]

### nginx routing
- **New paths needing a location block:** [describe or "none"]
- **Deployment order dependency:** [nginx must be reloaded AFTER / BEFORE service restart? describe]

### Frontend ↔ Backend contract
- **New fields sent by frontend:** [list field names and types, or "none"]
- **New fields returned to frontend:** [list, note camelCase]
- **Field name mappings required** (contactToApi / activityToApi): [describe or "none"]
- **Breaking change to existing callers:** [yes/no — if yes, which files break and how]
- **unwrapList() envelope:** [which shape does this endpoint return: {items}, {data}, or bare array]

### Auth / CORS
- **New origin needed in .NET CORS policy:** [hostname or "none"]
- **New scope or claim required:** [describe or "none"]
- **Works with Fastify-issued JWT:** [yes/no — confirm same secret/issuer/audience]

### Backend checklist
- [ ] JWT Bearer token accepted on new endpoints (tested with real login token)
- [ ] CORS preflight (OPTIONS) returns 204 for new endpoints from velocity.gabriels.net
- [ ] `contactId` is `string?` not `Guid?` on any new endpoint that accepts a contact filter
- [ ] `DateOnly` fields use registered Dapper handler (no raw parameter binding)
- [ ] Response envelope matches `unwrapList()` expectations
- [ ] Migration is wrapped in `BEGIN/COMMIT`, uses `IF NOT EXISTS`, inserts into `schema_migrations`
- [ ] No new direct DB writes to tables owned by the other service (see data ownership table)

**Listings-specific checks (only when touching listing pages or listing-crm endpoints):**
- [ ] `media.photos` treated as `string[]` (URL strings) — NOT `{ url: string }[]`
- [ ] Listing detail GET uses `vDotnetApi.getListing(id)` — `id` is the ES document `_id` string, not a UUID
- [ ] No direct ES calls from the frontend — all ES access goes through .NET endpoints
- [ ] CRM annotation endpoints use `listing_id TEXT` (ES `_id`), not a numeric or UUID key
- [ ] Wildcard alias queries use `_search` with `ids` query, NOT `_doc/{id}` GET

**Frontend tech stack (scan every PR regardless of backend impact):**
- [ ] No new `<script src="http...">` CDN tags in HTML files
- [ ] No `window.*` globals used to access third-party libraries
- [ ] No new `as any` overuse (flag if > 3 in a new file)
- [ ] No new files > 800 lines (flag for split if adding new)
- [ ] No hardcoded IP addresses or absolute API URLs in fetch calls
- [ ] New npm packages declared in PR notes with rationale
```

---

## Section 6: Frontend Tech Stack Rules

The frontend (`velocity-nextjs/`) is a **self-contained Next.js 19 + TypeScript + TanStack**
application. It must not depend on external HTML files, CDN scripts, or window
globals for third-party libraries.

### Hard rules — flag any violation in a PR review

| Rule | Wrong | Right |
|---|---|---|
| Third-party libraries | `<script src="https://cdn...">` in HTML | `npm install <pkg>` + ES import |
| Library access | `window.jsPDF`, `window.html2canvas`, `window.L` | `import jsPDF from 'jspdf'` |
| TypeScript types | `useState<any>('')` | `useState<string>('')` or proper type |
| New HTML files | Adding standalone `.html` pages | Not allowed — Next.js App Router only |
| Modifying root layout beyond meta/fonts | Adding raw `<script>`, `<style>` to `velocity-nextjs/app/layout.tsx` | Only `<meta>`, font `<link>`, `<title>` — all JS via npm |
| Inline styles on new components | Large `style={{ ... }}` blocks on new components | CSS classes or existing design tokens |
| DOM manipulation | `document.querySelector(...)` | React refs (`useRef`) |
| Hardcoded URLs/secrets | `fetch('http://172.18.x.x/...')` | Use `vApi`/`vDotnetApi`/`vPortfolioApi` |
| Very large single files | Component file > 800 lines (new file) | Split into sub-components |

### Allowed exceptions

- `window.vApi`, `window.vSocialApi`, `window.React` etc. in `main.tsx` —
  intentional compatibility bridges for legacy JSX ports. Do not remove.
- Existing large legacy ports (`ListingMarketingPanes.tsx`, `social-marketing.tsx`) —
  these are verbatim ports from JSX; splitting them is a separate refactor task.
- `window.L` in existing legacy files until Alex's CDN cleanup PR is merged.

### New npm package policy

Any PR that adds a new `npm install <pkg>` must declare it in the PR notes:

```
**New npm dependencies:**
- `jspdf@2.5.1` — PDF export for Tour/Print panes (replaces CDN)
- Rationale: removes CDN dependency, enables tree-shaking
```

### Trigger: always run this check on every PR

Regardless of whether the PR touches backend files, scan every PR diff for:

1. Any modification to `velocity-nextjs/app/layout.tsx` adding raw `<script>` or `<style>` tags — flag immediately
2. `<script src="http` in any `.html` file
3. `window\.[a-zA-Z]` in `.tsx`/`.ts` files (excluding `window.location`, `window.open`, `window.alert`, `window.confirm`, `window.addEventListener`, `window.dispatchEvent`, `window.VELOCITY_`, `window.vApi`, `window.vSocialApi`, `window.vPortfolioApi`, `window.vListingsApi`, `window.vDotnetApi`, `window.React`, `window.ReactDOM`, `window.ConfirmModal`, `window.EmailComposer`, `window.ActivityModalShared`, `window.InboxPage`, `window.LISTING_DATA`, `window.__velocity`, `window.emailProvider`)
4. `as any` more than 3 times in a new file
5. New files > 800 lines
6. Hardcoded IP addresses or absolute URLs in fetch/axios calls

If any of these are found: list them in the review as **Tech Stack flags** before approving the PR.

---

## Quick Reference Card

```
── Auth ───────────────────────────────────────────────────────────────
Login:            POST /api/auth/login              → Fastify (exact nginx match)
Register:         POST /dotnet-api/api/auth/register             → .NET  anon, rate-limited; body: {name,email,phone?,serviceArea?,password}; 200 {message} always (no enumeration)
Verify email:     POST /dotnet-api/api/auth/verify-email         → .NET  anon; body: {token}; 204 ok / 401 invalid-or-expired
Resend verify:    POST /dotnet-api/api/auth/resend-verification  → .NET  anon, rate-limited; body: {email}; 200 {message} always (no enumeration); invalidates prior tokens
Forgot password:  POST /dotnet-api/api/auth/forgot-password      → .NET  anon; body: {email}; 204 always (no enumeration)
Reset password:   POST /dotnet-api/api/auth/reset-password       → .NET  body: {token,newPassword}; 204
Refresh token:    POST /dotnet-api/api/auth/refresh              → .NET  body: {refreshToken}
Logout:           POST /dotnet-api/api/auth/logout               → .NET  body: {refreshToken}; 204
Token me:         GET  /dotnet-api/api/auth/me                   → .NET  JWT claims as structured object

── Contacts ──────────────────────────────────────────────────────────
Contacts list:    GET  /api/contacts                → Fastify
Contact detail:   GET  /api/contacts/:id            → Fastify
Update contact:   PATCH /api/contacts/:id           → Fastify
Delete contact:   DELETE /api/contacts/:id          → Fastify (soft-delete → Recycle Bin)
People (list):    GET  /api/people                  → Fastify
Add person:       POST /api/contacts/:id/people     → Fastify
Activities:       GET/POST /api/activities          → Fastify
Tasks:            GET/POST /dotnet-api/api/tasks    → .NET
Deals:            GET/POST /dotnet-api/api/deals    → .NET
Notes:            GET/POST /dotnet-api/api/contacts/:id/notes → .NET
Bulk status:      POST /api/contacts/bulk/status    → Fastify
Sources lookup:   GET  /api/contacts/lookup/sources → Fastify
Tags lookup:      GET  /api/contacts/lookup/tags    → Fastify

── Recycle Bin (soft-delete) ─────────────────────────────────────────
Trash list:       GET  /api/contacts/trash          → Fastify  {items, total}; includes sub-people (kind:'person')
Restore contact:  POST /api/contacts/:id/restore    → Fastify  clears deleted_at + un-dismisses provider
Permanent delete: DELETE /api/contacts/:id/permanent → Fastify  guard: deleted_at IS NOT NULL; idempotent 204
Restore person:   POST /api/people/:id/restore      → Fastify  404 if parent contact purged
Permanent person: DELETE /api/people/:id/permanent  → Fastify  idempotent 204

── Email ─────────────────────────────────────────────────────────────
Send email:       POST   /dotnet-api/api/email/send        → .NET  enqueues to email_outbox → SendGrid
Outbox list:      GET    /dotnet-api/api/email/outbox       → .NET  {items, total}
Cancel queued:    DELETE /dotnet-api/api/email/outbox/:id   → .NET  only 'queued' state; 204
Get signature:    GET    /dotnet-api/api/email/signature    → .NET  { signature: string|null }
Set signature:    PUT    /dotnet-api/api/email/signature    → .NET  body: { signature: string|null }; 204

── Listings (ES-backed, read-only) ───────────────────────────────────
Listings list:    GET  /dotnet-api/api/listings?view=mine|company|sold|mls|contract|offline
                                                    → .NET → ES
Listing detail:   GET  /dotnet-api/api/listings/:id → .NET → ES
Search filters:   GET  /dotnet-api/api/listings/search-filters → .NET (static)
  Note: :id is the ES document _id (e.g. "529-l-82278-f1002538879")

── Listing CRM annotations (PostgreSQL) ──────────────────────────────
Showings:         GET/POST/PATCH/DELETE /dotnet-api/api/listing-crm/:id/showings → .NET
Notes:            GET/POST/PATCH/DELETE /dotnet-api/api/listing-crm/:id/notes    → .NET
Expenses:         GET/POST/DELETE       /dotnet-api/api/listing-crm/:id/expenses → .NET
Instructions:     GET/PUT               /dotnet-api/api/listing-crm/:id/instructions → .NET
Expense cats:     GET /dotnet-api/api/listing-crm/expense-categories → .NET

── Permissions (embedded in JWT — no separate API call) ───────────────
Permission keys:  public.permissions          (global, append-only)
Role grants:      public.role_permissions     (role TEXT + permission_id UUID)
Active roles:     owner | admin | manager | agent
Seeded keys:      manage-mls-action-button    (admin only — owner excluded by migration 0035)
FE hook:          useHasPermission(key)  →  store/crm-auth.ts
FE util:          hasPermission(key)     →  store/crm-auth.ts (outside React)
.NET attr:        [RequirePermission("key")]

── Website Studio — Broker (/dotnet-api/api/website-studio/broker/) ───
Templates:        GET/POST/PUT/DELETE /homepage-templates[/:id]   → .NET  + POST /:id/activate
Settings:         GET/PUT  /settings, /style, /seo                → .NET
Google:           GET/PUT  /google-analytics, /google-maps        → .NET
Domain/SSL:       GET/PUT  /domain, /ssl                          → .NET
Carousel:         GET/POST /carousel/slides[?type=]               → .NET  returns {Slides, DisplayOption}
Carousel CRUD:    GET/PUT/DELETE /carousel/slides/:slideId        → .NET  slideId is UUID
Carousel ctrl:    PUT /carousel/slides/activate|deactivate|order  → .NET
Display opt:      GET/PUT  /carousel/display                      → .NET
Auto-activate:    GET + PUT /carousel/auto-activate/enable|disable → .NET
Feed:             GET/PUT  /carousel/new-listings                  → .NET
                  POST /carousel/check-feed                        → .NET
Videos:           GET /carousel/video-locations, /carousel/video-slides → .NET
Navigation:       GET/PUT  /navigation                            → .NET
Custom pages:     GET/POST/PUT/DELETE /custom-pages[/:id]         → .NET
Testimonials:     GET/POST/PUT/DELETE /testimonials[/:id]         → .NET
Press:            GET/POST/PUT/DELETE /press[/:id]                → .NET
Homepage design:  GET/PUT  /style-section, /footer, /address      → .NET
Setup:            GET /setup-status                               → .NET
Publish:          POST /publish · GET /publish/status             → .NET

── Website Studio — Agent (/dotnet-api/api/agent-website/) ────────────
Config:           GET /config                                      → .NET  (id_app_user + id_agent)
Activation:       GET/POST/DELETE /activation                      → .NET
Plan:             GET /plan                                        → .NET  (Stripe subscription status)
Templates:        GET/POST/PUT/DELETE /templates[/:templateId]    → .NET
                  POST /templates/:templateId/activate
Publish:          GET /publish/status · POST /publish             → .NET
Carousel:         same shape as broker carousel — all under /carousel/ → .NET

── Stripe (/dotnet-api/api/stripe/) ───────────────────────────────────
Customer:         POST /create-customer                            → .NET
Subscriptions:    GET /subscription · GET /subscriptions          → .NET
Checkout:         POST /checkout · POST /portal                   → .NET  (hosted Stripe pages)
Webhook:          POST /webhook                                    → .NET  (raw body required)
Products/prices:  GET /products · GET /prices                     → .NET
Payment methods:  GET /payment-methods                            → .NET
                  PUT /payment-methods/default · DELETE /payment-methods/:id
Cancel/resume:    POST /subscription/cancel · POST /subscription/resume → .NET
Invoices:         GET /subscription/invoices                      → .NET

── Context Management (/dotnet-api/api/users/{id}/contexts/) ──────────
List contexts:    GET  /api/users/{id}/contexts                    → .NET  any authenticated
Add context:      POST /api/users/{id}/contexts                    → .NET  RequireAdmin; body: {name, userType, idWebsite?, idAccountGroup?, idAccount?, idAgent?}
Remove context:   DELETE /api/users/{id}/contexts/{contextId}      → .NET  RequireAdmin; 400 if active or last context
Activate context: PUT  /api/users/{id}/contexts/{contextId}/activate → .NET  self only; 200 with reissue reminder; call /api/auth/reissue after

── User Management (/dotnet-api/api/users/) ───────────────────────────
List users:       GET  /api/users?role=&status=&userType=&page=&pageSize= → .NET  org-scoped; max 100/page
Get user:         GET  /api/users/:id                               → .NET  404 if different org
Patch profile:    PATCH /api/users/:id                             → .NET  self OR RequireAdmin; body: {firstName?,lastName?,phone?,agentTitle?}
Patch status:     PATCH /api/users/:id/status                      → .NET  RequireAdmin; body: {status: "active"|"inactive"}; syncs auth.credentials.active
Patch role:       PATCH /api/users/:id/role                        → .NET  RequireAdmin; body: {role: "owner"|"admin"|"manager"|"agent"}; caller must /api/auth/reissue after

── Infrastructure ─────────────────────────────────────────────────────
Staging server:   172.18.56.46
.NET port:        5100 (prod) / 5225 (local dev)
Fastify port:     3000
Portfolio port:   3001
ES host:          aws-smes-affinity-prod.gabriels.net (server-side only, not reachable from browser)
```

---

*Last updated: 2026-07-02 — Jeya*
*Changes (2026-07-02 — CLM-19653/19666/19668): Context management endpoints added under /api/users/{id}/contexts/. Next.js middleware refactored with public whitelist + permission map. AuthUser store gains userType field; TopNav isAgent now reads user_type from Zustand (reactive to context switch).*
*Changes (2026-07-02 — CLM-19648): User management endpoints added under /dotnet-api/api/users/: GET list (filters: role/status/userType, paged), GET by id, PATCH profile (self or admin), PATCH status (RequireAdmin; syncs auth.credentials.active), PATCH role (RequireAdmin; reissue token after). No migration — all columns existed. CLM-19649 closed (covered by PATCH role).*
*Changes (2026-07-02): JWT now includes `user_type: "broker"|"agent"` claim (migration 0040 — app_user_contexts.user_type; CLM-19766 + CLM-19767). `org_id` always populated. `/api/auth/me` exposes `userType`. Endpoint scope rule: broker → org_id only; agent → org_id + sub. Website Studio (broker + agent) + Stripe endpoints added to Quick Reference Card and Data Ownership table.*
*Changes (2026-06-29): Permissions system added — JWT now includes `permissions: string[]` claim; `public.permissions` + `public.role_permissions` tables (migrations 0033–0035); `useHasPermission()` / `hasPermission()` FE helpers; `[RequirePermission]` .NET attribute; manage-mls-action-button seeded to admin only (owner excluded by migration 0035 corrective fix).*
