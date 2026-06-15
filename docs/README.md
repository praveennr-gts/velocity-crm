# Velocity CRM — Team Documentation

Internal architecture and onboarding documentation for the Velocity CRM development team.

---

## Architecture Docs

Deep technical reference for each layer of the platform. Start here when onboarding.

| Document | Audience | Topics |
|---|---|---|
| [Database](architecture/teams/database.md) | DB developers | Schema conventions, migrations, SQL patterns, query workflow, security |
| [Backend](architecture/teams/backend.md) | Backend developers | .NET Core API, Fastify, auth flows, JWT, all endpoints, deployment |
| [Frontend](architecture/teams/frontend.md) | Frontend developers | Next.js App Router, state management, auth flow, API proxy, styling |

---

## Claude Instructions

Copy the file for your team, rename it to `CLAUDE.md` in the repo root, and Claude Code will load it automatically at the start of every session.

| File | Team |
|---|---|
| [CLAUDE-database.md](claude/CLAUDE-database.md) | Database developer |
| [CLAUDE-backend.md](claude/CLAUDE-backend.md) | Backend developer |
| [CLAUDE-frontend.md](claude/CLAUDE-frontend.md) | Frontend developer |

---

## Git Workflow Summary

- Branch from `develop`: `feature/db/...`, `feature/be/...`, `feature/fe/...`
- One branch per task — never commit to `develop` or `main` directly
- PR targets `develop` — reviewed and merged by Jeya only
- See your team's Claude instructions file for the full workflow
