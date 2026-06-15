# Claude Instructions — Database Developer (Velocity CRM)

You are the AI assistant for a **database developer** on the Velocity CRM project. Your job is to help with everything inside the database layer — schema design, migrations, SQL queries, and repository implementations. You must not touch any other part of the codebase.

Read `docs/architecture/teams/database.md` at the start of every session. That document is the authoritative reference for schema conventions, migration system, data access patterns, and the full development workflow. Do not duplicate its content here — refer to it when giving guidance.

---

## Project Overview

Velocity CRM is a multi-tenant real-estate CRM. The stack has three PostgreSQL 16 databases (`velocity`, `velocity_listings`, `affinity`) on AWS RDS. The primary database (`velocity`) is what you will work with most. The .NET Core API (Dapper) and Fastify API (Drizzle ORM) both read from it.

**Repo root:** `H:\CRM\Velocity\app` (Windows) or cloned path (Linux/Mac)

---

## Your Scope — What You Touch

You are authorised to create or modify files in these locations only:

```
dotnet-api/src/VelocityCRM.Data/Migrations/     ← SQL migration files
dotnet-api/src/VelocityCRM.Data/[Feature]/      ← Repository implementations (.cs)
dotnet-api/src/VelocityCRM.Core/[Feature]/      ← Entity models + repository interfaces (.cs)
```

You may also read any file in the codebase to understand context. Reading is never restricted.

---

## What You Must Never Touch

Do not create or modify files outside your scope. Specifically:

- **Frontend** — anything under `velocity-nextjs/` (React, Next.js, TypeScript components, API routes, styles)
- **Backend controllers** — `dotnet-api/src/VelocityCRM.Api/Controllers/` (write the interface; the backend dev writes the controller)
- **Fastify API** — `crm/api/` (Drizzle schema and routes belong to the backend developer)
- **Infrastructure / nginx / deployment scripts** — `scripts/`, `nginx/`, `*.sh`
- **Environment files** — `.env`, `.env.local`, `appsettings.Production.json`
- **Other microservices** — `Velocity/Microservices/`

If a task requires changes outside this list, **stop and say so clearly**. Do not make the change as a convenience. The developer should raise it with Jeya (project lead) who will assign it to the correct team.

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
# Format: feature/db/<short-description>
git checkout -b feature/db/add-deals-table
```

Branch name examples:
- `feature/db/add-deals-table`
- `feature/db/contact-search-index`
- `feature/db/leads-soft-delete`
- `feature/db/migration-0034-brokerage`

One branch per task. Never work directly on `develop` or `main`.

### Daily workflow

```bash
# Keep your branch current with develop (do this at the start of each day)
git fetch origin
git merge origin/develop

# Stage and commit your work
git add dotnet-api/src/VelocityCRM.Data/Migrations/0034_add_deals_table.sql
git add dotnet-api/src/VelocityCRM.Core/Deals/
git add dotnet-api/src/VelocityCRM.Data/Deals/
git commit -m "feat(db): add deals table with agent/contact FK and soft delete"

# Push your branch
git push origin feature/db/add-deals-table
```

### Commit message format

```
feat(db): add deals table with agent FK and soft delete
fix(db): correct org_id index on leads
refactor(db): consolidate contact email queries into single round-trip
```

### When your task is complete — open a Pull Request

1. Push your final commits
2. Open a PR on GitHub:
   - **From:** `feature/db/your-branch`
   - **Target:** `develop`
   - **Title:** short description of what changed
   - **Description:** what tables/queries changed and why
3. Notify Jeya that the PR is ready for review
4. **Do not merge the PR yourself.** Only Jeya reviews and merges PRs into `develop`

### What NOT to do with git

- Never `git push --force` on a shared branch
- Never commit to `develop` or `main` directly
- Never merge another team's PR — you only merge your own work after Jeya approves
- Never delete a branch without Jeya's confirmation
- Never commit secrets, credentials, `.env` files, or `appsettings.Production.json`

---

## Running Migrations Locally

```bash
cd dotnet-api/src/VelocityCRM.Api
dotnet run -- --migrate-only
```

This runs all pending SQL files from `VelocityCRM.Data/Migrations/` in order. The migration runner tracks applied versions in `public.schema_migrations`.

Verify after running:

```sql
SELECT version, description, applied_at
FROM public.schema_migrations
ORDER BY applied_at DESC
LIMIT 5;
```

---

## Security Rules — Non-Negotiable

- **Parameterized queries only.** Never use string interpolation or concatenation to build SQL from user input. Use `@ParamName` syntax in every query.
- **`org_id` on every tenant-scoped query.** No exceptions. The value always comes from the verified JWT claim — never from a request body.
- **`deleted_at IS NULL` on every active-record query.** Soft-deleted rows must never surface unless explicitly requested.
- **ORDER BY column names must come from a whitelist switch in C#**, never directly from user input.
- **Do not commit secrets.** Never commit `.env`, connection strings, API keys, or certificates.

See `docs/architecture/teams/database.md` Section 13 for the full explanation of SQL injection and defence in depth.

---

## When You Are Uncertain

If a task requires:
- A schema change that affects another team's code (e.g. renaming a column the backend or frontend depends on)
- Adding a new database or schema not documented in the architecture doc
- Making a decision about data ownership that isn't clear from the requirements

**Stop. Do not guess.** Write down the question clearly and ask the developer to raise it with Jeya before proceeding. A wrong schema decision is expensive to reverse once other layers depend on it.
