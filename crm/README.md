# Velocity CRM — Application

This folder contains the **Velocity CRM** application — frontend, API, and the CRM-owned database schema. It's the "main" deliverable of the project.

## What lives here

| Path | Purpose |
|---|---|
| `velocity_crm.html` | Main app shell. Loads React + Babel via CDN, mounts `<App/>` from `js/app.jsx`. Open this in a browser to run the CRM locally. |
| `agents.html`, `offices.html`, `teams.html`, `privacy.html`, `terms.html` | Auxiliary pages (agent management, legal). |
| `gabriels_logowhite.png` | App logo / favicon. |
| `js/` | All frontend JSX. No build step — Babel-standalone transforms in the browser. |
| `api/` | Fastify + Drizzle backend. Runs in a Docker container (`velocity-api`). |
| `db/migrations/` | CRM-owned PostgreSQL migrations. Numbered sequentially (`0001_init.sql`, etc.). |

## CRM-only scope

This application owns:
- Contacts, sub-people, activities, leads, dismissed-provider-contacts (its own DB)
- Two-way Gmail / Google Contacts sync
- Google Calendar pull
- All UI for managing the agent's pipeline

It **does not** own:
- The Listings database (read-only consumer — see `../listings/`)
- The Portfolio database (saved searches, alerts — shared with public websites — see `../portfolio/`)
- The public-facing broker/agent websites (simulated for development — see `../website/`)

## Running locally

See `api/DEPLOY.md` and `api/README.md` for the Docker workflow:

```
cd crm/api
docker build -t velocity-crm-api:dev .
docker run -d --rm --name velocity-api -p 3000:3000 \
  -e DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity" \
  --add-host=host.docker.internal:host-gateway \
  velocity-crm-api:dev
curl http://localhost:3000/health   # → {"status":"ok","db":true}
```

Then open `crm/velocity_crm.html` directly in a browser.

## Database

CRM uses its own PostgreSQL database (`velocity` by default). Migrations are applied manually for now via `psql`:

```
docker exec -i velocity-pg psql -U postgres -d velocity < crm/db/migrations/0007_xxx.sql
```

Migrations 0001–0006 are part of the baseline. New migrations get the next sequential number.

## Handoff notes

- No build step today (in-browser Babel). Production may want pre-compilation; see deploy handoff doc in `../docs/`.
- Sync logic and dismissed-set semantics are documented in `../docs/SYNC_HELP_NOTES.md`.
- Diagnostic helpers live on `window.__velocityDismissed()` and `window.__velocityForceSync()`.
