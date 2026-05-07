# Velocity Portfolio API

Fastify + Drizzle on PostgreSQL. Serves the Portfolio service: saved searches, saved listings, agent ↔ visitor messaging.

## Status

Phase 3 — core slice. Routes implemented:

- `GET /` and `GET /health` (public, no auth)
- `GET / POST / PATCH /sites` — broker / agent / property website registry (agent-only)
- `POST /users/register`, `GET / PATCH /users/me` — visitor identities
- `GET /accounts/mine`, `/accounts/by-agent`, `/accounts/:id`, `/accounts/:id/members`
- `GET / POST / PATCH / DELETE /saved-searches`
- `GET / POST / PATCH / DELETE /saved-listings`

Coming in subsequent phases:
- `listing_messages` (visitor ↔ agent chat threads per listing)
- `notifications` (in-app feed)
- `alert_deliveries` (SendGrid email-alert pipeline)
- Real auth (replacing dev-mode header bypass)
- Phase 2 multi-member account invites

## Run locally

Prereqs: `velocity-pg` Postgres container running, `velocity_portfolio` database created and migration `0001_portfolio_init.sql` applied (see `../db/migrations/`).

```bash
# Build the image
cd portfolio/api
docker build -t velocity-portfolio-api:dev .

# Run on port 3001 (CRM API uses 3000)
docker run -d --rm --name velocity-portfolio-api -p 3001:3001 \
  -e PORTFOLIO_DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity_portfolio" \
  -e NODE_ENV=development \
  --add-host=host.docker.internal:host-gateway \
  velocity-portfolio-api:dev

# Health check
curl http://localhost:3001/health
# → {"status":"ok","db":true}
```

## Auth (dev mode)

While `NODE_ENV != production`, every request can authenticate via headers:

| Header | Value |
|---|---|
| `X-Portfolio-Auth-Type` | `visitor` or `agent` |
| `X-Portfolio-User-Id` | UUID — required when type=visitor |
| `X-Portfolio-Agent-Id` | UUID — required when type=agent |

Example:

```bash
# Visitor reading their accounts
curl http://localhost:3001/accounts/mine \
  -H "X-Portfolio-Auth-Type: visitor" \
  -H "X-Portfolio-User-Id: 11111111-1111-1111-1111-111111111111"

# Agent listing their owned accounts
curl http://localhost:3001/accounts/by-agent \
  -H "X-Portfolio-Auth-Type: agent" \
  -H "X-Portfolio-Agent-Id: 22222222-2222-2222-2222-222222222222"
```

Production auth is TBD (visitor session validation against the broker website, agent JWT validation against the host platform). When implemented, the dev-mode headers are rejected.

## Architecture notes

- **`PORTFOLIO_DATABASE_URL` is intentionally separate from CRM's `DATABASE_URL`.** The two databases may live on different Postgres servers eventually. Code never assumes same-server.
- **`agent_id` is a logical FK only** to the CRM agents table. Not enforced at DB level because the two databases may live on different servers. Application enforces consistency.
- **Listings are in ElasticSearch** — Portfolio stores only listing IDs. The website / CRM fetches listing details from ES on display.
- **Saved searches' `criteria` is JSONB** — Portfolio doesn't interpret search filters. ElasticSearch executes them when alerts fire or visitors view results.

## Folder layout

```
portfolio/api/
  Dockerfile
  package.json
  tsconfig.json
  .env.example
  README.md (this file)
  src/
    server.ts           Fastify boot
    lib/
      env.ts            Zod-validated environment
      auth.ts           Actor resolution (visitor / agent)
      account-access.ts Authorization helper used by every account-scoped route
    db/
      schema.ts         Drizzle table definitions (mirrors db/migrations/)
      client.ts         Pool + Drizzle adapter
    routes/
      sites.ts
      users.ts
      accounts.ts
      saved-searches.ts
      saved-listings.ts
```
