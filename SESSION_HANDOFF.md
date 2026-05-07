# Session Handoff — Velocity CRM Project

Current snapshot of project state for AI agent continuity. **If you're picking up a session after a context loss, read this end-to-end first.** Then check `git log --oneline` and `CLAUDE.md`.

Last updated: **May 7, 2026** — mid-Phase 4 of Portfolio service build.

---

## Project structure (post-reorg)

```
Velocity CRM/                  ← project root
├── README.md                  ← architecture overview
├── CLAUDE.md                  ← AI agent context, file map
├── SESSION_HANDOFF.md         ← this file
├── .gitignore
├── .git/                      ← Git initialized May 7, 2026
│
├── crm/                       ← Velocity CRM application
│   ├── velocity_crm.html      ← main app shell
│   ├── agents.html, ...
│   ├── js/                    ← all CRM frontend JSX
│   ├── api/                   ← CRM Fastify API (port 3000)
│   └── db/migrations/         ← CRM Postgres migrations
│
├── website/                   ← simulated public broker / agent websites
│   ├── affinity_listing.html
│   ├── affinity_listings.html
│   ├── print_listing.html
│   └── js/affinity-data.js
│
├── portfolio/                 ← Portfolio service (saved searches, listings, alerts)
│   ├── db/migrations/0001_portfolio_init.sql
│   └── api/                   ← Portfolio Fastify API (port 3001)
│       ├── src/
│       │   ├── server.ts
│       │   ├── lib/{env,auth,account-access}.ts
│       │   ├── db/{schema,client}.ts
│       │   └── routes/{sites,users,accounts,saved-searches,saved-listings,listing-messages,notifications}.ts
│       ├── package.json, tsconfig.json, Dockerfile
│       └── README.md
│
├── listings/                  ← MLS read-only consumer (scaffolding only — DB connection layer not yet built)
│   └── README.md
│
└── docs/                      ← project plans, deploy handoff, sync notes
    ├── VELOCITY_CRM_DEPLOY_HANDOFF.{html,pdf}
    ├── Social Media Project Plan.pdf
    └── SYNC_HELP_NOTES.md
```

---

## Git checkpoints (most recent first)

```
880bb96  Portfolio Phase 3 follow-up: listing-messages + notifications routes
1c2df85  Portfolio Phase 3: API package + core route handlers (verified end-to-end)
a7229ca  Portfolio Phase 2: Drizzle schema.ts + db client.ts in portfolio/db/
ae866e9  Portfolio Phase 1: initial schema + migration applied
ea8fc3a  Add website/js/affinity-data.js — listing data bridge for simulation pages
c44600a  Reorganize: partition project into crm/, website/, portfolio/, listings/, docs/
c463cf2  Baseline: Velocity CRM pre-reorganization
```

Any commit can be reached with `git reset --hard <hash>`. Use `git log --stat <hash>` to see what each touched.

---

## Two backend services (separate Fastify processes)

| Service | Folder | Port | Database | Status |
|---|---|---|---|---|
| CRM API | `crm/api/` | 3000 | `velocity` (Postgres) | Production-ready for sync slice 1 |
| Portfolio API | `portfolio/api/` | 3001 | `velocity_portfolio` (Postgres) | Routes complete, frontend wiring in progress |

Both run in Docker against the same `velocity-pg` container today. In production they may move to separate Postgres servers via env-var URL changes alone — code never assumes same-server.

### Run both APIs locally

```bash
# CRM API (port 3000)
cd crm/api
docker build -t velocity-crm-api:dev .
docker run -d --rm --name velocity-api -p 3000:3000 \
  -e DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity" \
  --add-host=host.docker.internal:host-gateway \
  velocity-crm-api:dev

# Portfolio API (port 3001)
cd ../../portfolio/api
docker build -t velocity-portfolio-api:dev .
docker run -d --rm --name velocity-portfolio-api -p 3001:3001 \
  -e PORTFOLIO_DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity_portfolio" \
  -e NODE_ENV=development \
  --add-host=host.docker.internal:host-gateway \
  velocity-portfolio-api:dev

curl http://localhost:3000/health   # → {"status":"ok","db":true}
curl http://localhost:3001/health   # → {"status":"ok","db":true}
```

### Frontend (no build step)

```bash
# .claude/serve.ps1 serves the project root on http://localhost:8091/
# (port 8091 because OneDrive holds an old urlacl on 8090 on this machine).
powershell -ExecutionPolicy Bypass -File ".claude\serve.ps1"

# Open in browser:
http://localhost:8091/crm/velocity_crm.html?admin=1
```

---

## Where Phase 4 picks up (current in-flight task)

**Goal:** wire the CRM Listings + Portfolio tabs (Alex's design from Claude Design, currently in `crm/js/listings.jsx`) to call the real Portfolio API at `http://localhost:3001`. Replace the mock `LISTING_DATA` arrays and in-memory saved-search/saved-listing state with real `fetch()` calls.

**Endpoints the CRM frontend will use:**
- `GET /accounts/by-agent` — list accounts the current agent owns
- `GET /accounts/:id/members` — see who's on each account (the visitors)
- `GET /saved-searches?accountId=...` — pull a contact's saved searches
- `POST /saved-searches` — agent creates a saved search FOR a visitor (source=agent_suggestion)
- `GET /saved-listings?accountId=...` — pull a contact's saved listings + status
- `POST /saved-listings` — agent suggests a listing (source=agent_suggestion, status=Suggested)
- `PATCH /saved-listings/:id` — change status (Interested → Toured, etc.)
- `GET /listing-messages?accountId=...&listingId=...` — read a chat thread
- `POST /listing-messages` — agent replies in a thread

**CRM-side auth header for Portfolio API calls (dev mode):**
```
X-Portfolio-Auth-Type: agent
X-Portfolio-Agent-Id: <agentId from CRM session>
```

**Files that need editing:**
- `crm/js/api-client.js` — add `window.vPortfolioApi` parallel to `window.vApi` for Portfolio calls
- `crm/js/listings.jsx` — `ListingsTab` and `PortfolioTab` components
- Possibly `crm/js/data.js` — replace `LISTING_DATA` mock or repurpose it for ElasticSearch responses (TBD with the listings team)

**Architectural note:** the Portfolio API does NOT serve listing details — only listing IDs and metadata (status, notes, who saved it). Actual listing details (price, photos, address, beds, baths) are sourced from the listings infrastructure (ElasticSearch + MLS database). For now, while the listings backend isn't wired up, we'll use the existing `LISTING_DATA` mock as the listing-detail source. When the real listings backend ships, that mock gets swapped for actual API calls.

---

## What's been verified working (don't re-test unless something regressed)

### Sync slice 1 (CRM ↔ Google Contacts)

✅ All 7 sync test scenarios end-to-end (see git log around `c463cf2` and earlier commits before Git was initialized — the sync work happened in the session immediately preceding this one). Highlights:
- Linkage persistence (syncId / resourceName / syncSource) survives refresh
- Bidirectional push and pull
- Multi-person household sync
- Manual dismiss + restore
- Bulk import
- Field-level merge with deletion-aware semantics

### Portfolio API (Phase 3)

✅ Verified end-to-end via curl on May 7:
1. Agent created a broker site
2. Visitor registered (auto-account + member created)
3. Visitor lists their accounts (visitor auth path)
4. Visitor creates a saved search → `source='visitor'`
5. Agent reads the same saved search (agent auth path)
6. Visitor sends a `listing_messages` message about a listing
7. Agent replies in the same thread; both can read in time order with correct author attribution
8. `notifications/unread-count` returns clean empty feed

---

## Known issues / quirks

1. **Empty `api/` folder reappeared at root?** It was deleted earlier but OneDrive sometimes recreates empty folders. Safe to delete; not tracked by Git.
2. **Port 8090 is reserved by Windows HTTP.SYS** on this machine (stale URL ACL from a prior session). The serve script uses 8091 instead.
3. **Em-dashes in JSON request bodies via curl** can trigger `FST_ERR_CTP_INVALID_CONTENT_LENGTH`. This is a curl/bash issue, not an API bug — real frontend code is unaffected.
4. **Password hashing in `portfolio/api/src/routes/users.ts`** uses a placeholder (`hashPasswordDevOnly`). Real implementation (bcrypt or argon2id) is a TODO — the dev team should swap before any production traffic.
5. **Real auth for Portfolio API is TBD.** Today, dev-mode header auth (`X-Portfolio-Auth-Type`, `X-Portfolio-User-Id`, `X-Portfolio-Agent-Id`) is the only path. Production needs visitor-session validation against broker websites + agent JWT validation against the host platform.

---

## Diagnostic helpers (live in browser console)

While running the CRM frontend:

```javascript
window.__velocityDismissed()     // inspect dismissed-set state across in-memory + localStorage + server
window.__velocityForceSync()     // force a bidirectional Google Contacts sync (skips debounce)
window.__velocityDebugDismissed = true   // re-enable per-call addDismissed stack traces
```

---

## What's deferred / on the roadmap

| Item | Status | Notes |
|---|---|---|
| Phase 4: CRM frontend wiring to Portfolio API | **In progress** | Where to resume |
| Phase 5: Website simulation pages → Portfolio API | Pending | Same pattern, different surface |
| Phase 6: SendGrid email pipeline + side-effect notification creation | Pending | Need SendGrid API key |
| Real Portfolio auth (replacing dev-mode headers) | Pending | Needs broker-site + host-platform integration |
| Phase 2 multi-member account invites | Pending | Schema supports it; UI is post-launch |
| Buyer Profile modal (driven by Listings tab fields) | Pending | Was queued before Portfolio service moved up the priority |
| Outlook Microsoft Graph contact sync | Deferred | Mirrors Gmail; user is on Gmail |
| Email + Calendar full test cycles | Deferred | Same rigor as contact sync slice 1 |
| Last-Action investigation | Resolved | Was a UX call (label flips Last Action / Last Contact / "Created") — see PFLIO_CFG in data.js |

---

## When in doubt

1. Read the per-folder `README.md` (one in each top-level folder) — they explain ownership, scope, integration points
2. `git log --stat <commit-hash>` — see exactly what changed in any prior commit
3. The CRM API and Portfolio API both have heavily-commented `routes/` files — pattern-match from existing handlers when adding new ones
4. **Don't speculate about state — verify with curl or psql.** Diagnostic helpers exist for a reason.
