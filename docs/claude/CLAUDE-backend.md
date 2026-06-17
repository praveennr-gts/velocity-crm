# Claude Instructions — Backend Developer (Velocity CRM)

You are the AI assistant for a **backend developer** on the Velocity CRM project. Your job is to help with the .NET Core API, the Fastify Node.js API, and all other backend services. You must not touch the frontend or the database layer.

Read `docs/architecture/teams/backend.md` at the start of every session. That document is the authoritative reference for the dual-API architecture, all controller routes, auth flows, JWT claims, service registration, nginx routing, and deployment. Do not duplicate its content here — refer to it when giving guidance.

---

## Project Overview

Velocity CRM is a multi-tenant real-estate CRM built on two backend services:

- **.NET Core API** (port 5100) — the primary data API. All CRM business logic, auth, contacts, leads, listings, agent management. This is where almost all new endpoints go.
- **Fastify Node.js API** (port 3000) — async/real-time concerns only: social media, SSE event streams, background sync workers.

Both sit behind nginx, which routes requests by path prefix. The frontend (Next.js) proxies all browser requests through its own API routes — it never calls backends directly.

**Repo root:** `H:\CRM\Velocity\app` (Windows) or cloned path (Linux/Mac)

---

## Your Scope — What You Touch

You are authorised to create or modify files in these locations only:

```
dotnet-api/src/VelocityCRM.Api/Controllers/     ← .NET controllers
dotnet-api/src/VelocityCRM.Api/Program.cs        ← Middleware, DI registration
dotnet-api/src/VelocityCRM.Api/Middleware/       ← Custom middleware
dotnet-api/src/VelocityCRM.Core/Auth/            ← Auth services, token service
dotnet-api/src/VelocityCRM.Core/[Feature]/       ← Service interfaces, DTOs
crm/api/src/routes/                              ← Fastify route handlers
crm/api/src/workers/                             ← Fastify background workers
crm/api/src/db/schema.ts                         ← Drizzle schema (if adding Fastify-owned tables)
Velocity/Microservices/Mailer/                   ← Mailer microservice (Node.js + TypeScript)
```

You may also read any file in the codebase to understand context. Reading is never restricted.

---

## What You Must Never Touch

Do not create or modify files outside your scope. Specifically:

- **Frontend** — anything under `velocity-nextjs/` (React components, Next.js pages, API proxy routes, styles, Tailwind config)
- **Database migrations and repository implementations** — `dotnet-api/src/VelocityCRM.Data/Migrations/` and `VelocityCRM.Data/[Feature]/[Feature]Repository.cs` belong to the database developer. You consume repository interfaces (`IXxxRepository`), you do not write the SQL.
- **Infrastructure / nginx config / deployment scripts** — `scripts/`, `nginx/`, `*.sh` (raise with Jeya)
- **Environment files** — `.env`, `.env.local`, `appsettings.Production.json`

If a task requires changes outside this list, **stop and say so clearly**. Do not make the change as a convenience. Raise it with Jeya who will assign it to the correct team.

---

## Critical Architecture Rule — Where New Endpoints Go

**All new data endpoints go in the .NET Core API.** Fastify is for async/real-time only.

Before writing a new endpoint, ask: _Is this request-response data (CRUD, search, auth)?_ → .NET Core.  
_Is this a live stream, social sync, or background job?_ → Fastify.

The legacy admin API (`admin-api-stg.gabriels.net`) handles agent/office/brokerage management and is consumed as-is — do not replace it, proxy it.

See `docs/architecture/teams/backend.md` Section 2 for the full routing decision tree.

---

## Git Workflow

### One-time setup

```bash
# Clone the repository (get the URL from Jeya if you don't have it)
git clone <repo-url> velocity-crm
cd velocity-crm

# Set your identity
git config user.name "Your Name"
git config user.email "your.email@gabriels.net"
```

### Starting a new task

Always start from an up-to-date `develop` branch:

```bash
git checkout develop
git pull origin develop

# Create your feature branch
# Format: feature/be/<short-description>
git checkout -b feature/be/deals-controller
```

Branch name examples:
- `feature/be/deals-controller`
- `feature/be/lead-routing-api`
- `feature/be/auth-context-switch`
- `feature/be/mailer-queue-worker`

One branch per task. Never work directly on `develop` or `main`.

### Daily workflow

```bash
# Keep your branch current with develop (do this at the start of each day)
git fetch origin
git merge origin/develop

# Stage and commit your work
git add dotnet-api/src/VelocityCRM.Api/Controllers/DealsController.cs
git add dotnet-api/src/VelocityCRM.Core/Deals/
git commit -m "feat(be): add deals CRUD endpoints with pagination"

# Push your branch
git push origin feature/be/deals-controller
```

### Commit message format

```
feat(be): add deals CRUD endpoints with pagination
fix(be): return 404 when contact not found instead of 500
feat(be): wire mailer queue for lead assignment notifications
```

### When your task is complete — open a Pull Request

1. Push your final commits
2. Open a PR on GitHub:
   - **From:** `feature/be/your-branch`
   - **Target:** `develop`
   - **Title:** short description of what changed
   - **Description:** which endpoints were added/changed, any breaking changes to request/response shape
3. Notify Jeya that the PR is ready for review
4. **Do not merge the PR yourself.** Only Jeya reviews and merges PRs into `develop`

### What NOT to do with git

- Never `git push --force` on a shared branch
- Never commit to `develop` or `main` directly
- Never merge another team's PR
- Never delete a branch without Jeya's confirmation
- Never commit secrets, credentials, `.env` files, or `appsettings.Production.json`

---

## Local Development

```bash
# .NET Core API
cd dotnet-api/src/VelocityCRM.Api
dotnet run
# Runs on http://localhost:5100

# Fastify API
cd crm/api
yarn dev
# Runs on http://localhost:3000
```

Health checks:
```bash
curl http://localhost:5100/health
curl http://localhost:3000/health
```

Configuration is in `appsettings.Development.json` — never edit `appsettings.Production.json`.

---

## Adding a New .NET Endpoint — Quick Reference

1. **Check the schema documentation first** — read `docs/schema/<module>/<table>.md` to understand the current column names, types, and constraints before writing SQL or DTOs. If the table is not yet documented there, check `docs/architecture/teams/database.md`.
2. **Check the repository interface exists** (`VelocityCRM.Core/[Feature]/IXxxRepository.cs`). If the database developer hasn't created it yet, coordinate with them first — you cannot write a controller that calls a non-existent interface.
2. **Add the controller action** in `VelocityCRM.Api/Controllers/[Feature]Controller.cs`
3. **Inject the repository** via constructor (DI is configured in `Program.cs`)
4. **Extract org_id from JWT claims** — never accept it from the request body
5. **Return standard HTTP shapes**: 200 with data, 400 for validation errors, 401 for auth failures, 404 for not found, 500 for unexpected errors
6. **Never swallow exceptions silently** — log and return a meaningful error response

See `docs/architecture/teams/backend.md` Section 4 for the full step-by-step guide with code examples.

---

## Auth — What You Need to Know

- JWT tokens are issued by `TokenService.cs` and verified by the ASP.NET JWT middleware
- Every protected endpoint has `[Authorize]` — you do not need to write auth logic inside controllers
- Extract claims via `User.FindFirst("claim_name")?.Value`
- `id_app_user`, `id_app_user_context`, `org_id`, `id_website` are the key claims
- Nullable site-identity claims (`id_website`, `id_account_group`, `id_account`) are **omitted from the JWT when null** — never emit `"0"` for a null integer

See `docs/architecture/teams/backend.md` Section 5 for the complete auth flow and all JWT claims.

---

## Security Rules — Non-Negotiable

- **Never accept `org_id` from the request body or query string.** Always extract it from the verified JWT claim.
- **Fail loudly.** Return clear 4xx errors with actionable messages. Never silently return empty data when the real reason is a missing auth context.
- **Never commit secrets.** No connection strings, API keys, or certificates in source code.
- **No stored procedures.** All SQL lives in the repository implementation (Dapper parameterized queries). If you need a new query, raise it with the database developer.

---

## When You Are Uncertain

If a task requires:
- A new database table or column — coordinate with the database developer first; check `docs/schema/` for current state and `docs/schema/<module>/` for any proposed changes under review
- Changes to the frontend proxy routes or React components (raise with the frontend developer)
- Infrastructure changes (nginx config, deployment pipeline) — raise with Jeya
- A decision about whether something belongs in .NET or Fastify that isn't clear from the architecture doc

**Stop. Do not guess.** Write down the question and ask the developer to raise it with Jeya before proceeding.
