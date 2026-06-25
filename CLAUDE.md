# Velocity CRM — Project Context

> This file is the first thing any Claude session should read.
> It describes the current architecture, hard rules, team ownership, and key file locations.
> For in-flight work, also read `docs/api/BACKEND_BRIEF.md` and check memory files.

---

## What This Project Is

**Velocity CRM** — a multi-tenant real-estate CRM for brokerages and agents, built on top of the BWS (Broker Website System) platform. Agents self-register via BWS. Each brokerage is a separate tenant (`org_id`). The platform is clean-break — no integration with the legacy CRM (`crm.leadmanagement`). Legacy is reference only.

**Live staging:** `https://suite.gabriels.ai`
**Repo root:** `H:\CRM\Velocity\app`

---

## Team Roles

| Person | Role | Owns |
|--------|------|------|
| Jeya | DB / Backend | Schema, migrations, .NET API, architecture |
| Mike | FE Lead | Next.js pages, components, design system |
| Alex | FE | Components, modal system, frontend features |

- Never change styles, layout, colors, or spacing without Mike's explicit approval. Report mismatches only — do not fix them.
- Design ownership is Mike's. Even small visual "alignment" fixes require his sign-off.

---

## Current Stack

### Frontend
- **Next.js 15** (App Router) + React 19 + TypeScript — `velocity-nextjs/`
- State: Zustand (`store/crm-auth.ts` for auth, `store/` for domain state)
- UI: NextUI + Tailwind CSS
- Auth store: `useAuth()`, `useHasPermission(key)` for permission-gated UI

### Backend — two services, strictly separated

| Service | Port | Owns | Tech |
|---------|------|------|------|
| **.NET API** | `5100` | All data (contacts, activities, tasks, deals, notes, campaigns, auth, JWT) | ASP.NET Core, Dapper, PostgreSQL |
| **Fastify API** | `3000` | Async / real-time only (social publishing, sync, OAuth tokens, SSE events) | Node 20, Drizzle ORM, BullMQ |

**New endpoints always go to .NET unless they are async/real-time.** Never add Drizzle DB queries to Fastify for new features.

### Legacy Admin API (do NOT replace)
- `https://admin-api-stg.gabriels.net` — legacy .NET 4.8 service
- Owns: `/api/Agents/Search`, `/api/MlsIntegration/`, `/api/Brokerage/`, office/team management
- Next.js env var: `ADMIN_API_ENDPOINT=https://admin-api-stg.gabriels.net`
- Use it as-is — do not rebuild these routes in the new .NET API

### Database
- **PostgreSQL 16** — primary data store
- All migrations: `dotnet-api/migrations/` — sequential numbered files (`0001_...sql` → `0036_...sql`)
- Never edit existing migrations. Always add a new numbered file.
- Multi-tenant: every query scoped by `org_id`. Agent-scoped data also needs `agent_id`.

### Infrastructure
- **nginx** routes by path prefix — see `docs/api/BACKEND_BRIEF.md` for the full routing table
- **Server (Linux):** `jeyam@172.18.56.46` — nginx + Node + .NET API
- **Windows node server:** `172.18.7.19` — NSSM Node.js microservices
- **Mailer microservice:** `H:\CRM\Velocity\Microservices\Mailer` — Node 20 + TS + PostgreSQL

---

## Key Environment Variables

```
VELOCITY_API_ENDPOINT=http://localhost:5100    # .NET API (tunnel in dev)
ADMIN_API_ENDPOINT=https://admin-api-stg.gabriels.net  # legacy Admin API (no tunnel needed)
```

---

## .NET API Pattern (for new endpoints)

```
VelocityCRM.Core/       → interfaces (IContactRepository, etc.)
VelocityCRM.Data/       → Dapper implementations + SQL
VelocityCRM.Api/
  Controllers/          → inherits ApiControllerBase → gets OrgId / AgentId from JWT
  Common/               → RequirePermissionAttribute, ApiControllerBase
Program.cs              → DI registration
```

All controllers inherit `ApiControllerBase` which carries `[Authorize]` — every endpoint is JWT-protected by default.

---

## Auth & Permissions

- JWT issued by .NET API — claims: `org_id`, `sub` (agent id), `role`, `permissions[]`
- Permission keys seeded in `role_permissions` DB table
- Backend guard: `[RequirePermission("key")]` attribute
- Frontend gate: `useHasPermission("key")` hook — must be called before any early return (React rules of hooks)
- Next.js edge middleware: use `platformRole` from JWT only (no Zustand access in edge runtime)

---

## SQL Schema Standards (apply to every migration — no exceptions)

- Primary keys: `uuid NOT NULL DEFAULT gen_random_uuid()`
- Timestamps: `timestamptz` always — never bare `timestamp`
- Every table: `created_at timestamptz NOT NULL DEFAULT now()`
- Every mutable table: `updated_at timestamptz NOT NULL DEFAULT now()` + `set_updated_at` trigger
- Multi-tenancy: `org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE`
- Soft deletes: `deleted_at timestamptz` (nullable) — never a boolean flag
- Constraints named: `uq_<table>_<cols>`, `chk_<table>_<col>`, `fk_<table>_<ref>`
- Index on every FK column: `CREATE INDEX idx_<table>_<col> ON <table>(<col>)`
- Enums as `text` with `CHECK` constraint — avoids `ALTER TYPE` pain
- Migration files: wrapped in `BEGIN; ... COMMIT;`, version inserted into `schema_migrations`
- DDL: always `IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` — safe to re-run
- **Never create a new schema without Jeya's explicit approval**

---

## Hard Rules — Never Do These

- **No schema changes without Jeya's approval** — even small column additions
- **No design/style/color/spacing changes without Mike's approval**
- **No legacy CRM integration** — `crm.leadmanagement` is reference only; all clients migrate to BWS
- **No new Drizzle/Fastify DB queries** for data features — all new data endpoints go to .NET
- **No silent fallbacks** — if session context or a required service is missing, return a clear 4xx with an actionable message. Never reroute silently.
- **No quick fixes** — always understand root cause and implement the proper modern solution
- **No hardcoded IPs or absolute API URLs** in fetch calls
- **Never commit:** `.env.local`, `*.pfx`, `*.p12`, `docs/ssl_cert/`, `appsettings.Production.json` with real keys, `docs/team/migration-handoff.md` without separate review
- **Never push or deploy** without confirming with Jeya first
- **Never reset credentials** — always ask before changing any account credentials

---

## Commit Format

```
CLM-XXXXX: <ticket title> [+ additional notes if needed]
```

Every commit tied to a Jira ticket must start with the ticket ID. Commits without a ticket: plain descriptive message.

---

## Jira Workflow Rules

1. Get Jeya's approval before starting any ticket
2. Deep-analyze whether the ticket is still necessary before starting
3. Always use the most modern approach — not legacy patterns
4. Commit format: `CLM-XXXXX: title [notes]`
5. After completion: two separate Jira comments — (1) what changed, (2) commit/PR link
6. Move ticket to "Ready for Production" after both comments are posted
7. Do Jira actions one-by-one with time intervals — never batch API calls

---

## PR Review Process

Every PR from Mike or Alex follows the 13-step process at:
`docs/process/pr-review-process.md`

**First gate (Step 1):** `docs/PR/<number>.md` must exist on the branch before review begins. If missing, send the generation prompt and stop.

---

## Key Docs

| Doc | Purpose |
|-----|---------|
| `docs/api/BACKEND_BRIEF.md` | Full API reference, nginx routing table, data ownership — read this every session |
| `docs/process/pr-review-process.md` | 13-step mandatory PR review process |
| `docs/process/backend-punchlist.md` | Outstanding backend gaps and completed items |
| `docs/PR/<number>.md` | Per-PR backend notes (required before review) |

---

## Code Quality Standards

- Think like a senior engineer at a top-tier company — always
- No `as any` overuse (flag if > 3 in a new file)
- No new files > 800 lines
- No comments explaining WHAT — only WHY (hidden constraints, non-obvious invariants)
- Typed enums over open strings; npm packages over CDN; proper imports over window globals
- Fail loudly: 4xx errors with actionable messages at system boundaries (user input, external APIs)

---

*Last updated: 2026-06-25 — Jeya*
