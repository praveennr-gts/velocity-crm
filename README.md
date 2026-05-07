# Velocity CRM — Project Root

Real estate CRM for Gabriels Digital Marketing Suite. Target deployment: AWS at `velocity.gabriels.net`.

## Project structure

```
.
├── README.md                ← (this file)
├── CLAUDE.md                ← AI agent / dev context (read first if picking up work)
├── SESSION_HANDOFF.md       ← In-progress session notes — most recent state
├── .gitignore
│
├── crm/                     ← Velocity CRM application (frontend + API + DB)
├── website/                 ← Simulated public website pages (development only)
├── portfolio/               ← Portfolio service (saved searches, alerts) — scoping
├── listings/                ← MLS listings read-only consumer — scoping
│
└── docs/                    ← Out-of-band documentation, project plans, handoff PDFs
```

Each top-level subfolder has its own `README.md` explaining scope, ownership, and integration points.

## Quick start

To run the CRM locally:

```bash
# 1. Start Postgres (one-time)
docker run -d --name velocity-pg -p 5432:5432 \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=velocity \
  postgres:16

# 2. Apply migrations
for m in crm/db/migrations/*.sql; do
  docker exec -i velocity-pg psql -U postgres -d velocity < "$m"
done

# 3. Build + run the API
cd crm/api
docker build -t velocity-crm-api:dev .
docker run -d --rm --name velocity-api -p 3000:3000 \
  -e DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity" \
  --add-host=host.docker.internal:host-gateway \
  velocity-crm-api:dev
curl http://localhost:3000/health    # → {"status":"ok","db":true}

# 4. Open the frontend
# Open crm/velocity_crm.html in a browser
```

## Architecture summary

The project is organized around **three logical applications** plus the CRM, structured so each can be deployed independently when the time comes:

| Application | Folder | DB | Notes |
|---|---|---|---|
| Velocity CRM | `crm/` | `velocity` (Postgres) | Owned by this project. Standalone. |
| Portfolio service | `portfolio/` | `velocity_portfolio` (Postgres, may move to its own server) | Shared between CRM and public broker websites. |
| Listings (MLS data) | `listings/` | External — read-only | Already exists; this project is just a consumer. |
| Public website (simulation) | `website/` | None | Dev simulation only. Production replaces with real broker site URLs. |

Read the per-folder README for details on each.

## Environment variables

```
DATABASE_URL              # CRM DB
PORTFOLIO_DATABASE_URL    # Portfolio DB (may differ from CRM in prod)
LISTINGS_DATABASE_URL     # MLS listings DB (read-only)
```

In development all three may point at the same Postgres instance with different database names. In production they may live on separate servers.

## Status

- ✅ Sync slice 1 complete (Gmail two-way contact sync verified end-to-end)
- ✅ Listings, Portfolio, Deals tabs upgraded with design from Claude Design
- 🚧 Buyer Profile modal — next up
- 🚧 Portfolio service build — scoping
- 🚧 AWS deployment — see `docs/VELOCITY_CRM_DEPLOY_HANDOFF.pdf`

See `SESSION_HANDOFF.md` for current in-progress work.
