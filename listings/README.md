# Listings — Read-Only MLS Consumer (currently: temporary local DB)

This folder holds the **connection layer + typed schemas** for accessing the listings catalog the CRM and broker websites read from. In production this is an existing nationwide listings database populated from MLS feeds. In dev we run a temporary local Postgres database (`velocity_listings`) so the CRM exercises the real data flow.

## Status: Temporary dev DB wired (May 12, 2026)

Migrations 0001–0003 stand up a local `velocity_listings` Postgres database that the CRM API reads as the `listings_reader` role. When the real listings source comes online, replace `LISTINGS_DATABASE_URL` (or the body of `db/client.ts`) — nothing else moves.

## Critical rule: this is READ-ONLY

The listings database is owned by another team / service. From this project's perspective:

- ❌ **Do not** write migrations against the real listings DB (the local dev migrations are temporary scaffolding)
- ❌ **Do not** modify any listings tables from the CRM API
- ❌ **Do not** assume the schema is stable across versions — coordinate with the listings team before any change
- ✅ **Do** type the rows we read for safety (`db/schema.ts`)
- ✅ **Do** keep the connection read-only at the user / role level (`listings_reader`)
- ✅ **Do** version the schema types here so we know what shape we expect

Treat this database the way you'd treat a third-party API: a contract, not a place we own.

## Folder structure

```
listings/
  README.md                            ← (this file — design contract)
  db/
    migrations/
      0001_listings_init.sql           ← table schema + indexes
      0002_seed_demo_listings.sql      ← generated INSERTs (30 demo NYC listings)
      0003_grant_reader_role.sql       ← read-only listings_reader role
      _generate_seed.js                ← Node script that emits 0002 from JS source

crm/api/src/db/
  listings-schema.ts                   ← Drizzle types for SELECTs
  listings-client.ts                   ← read-only pool (LISTINGS_DATABASE_URL)
crm/api/src/routes/
  listings.ts                          ← GET /listings, GET /listings/:id
```

Why the TypeScript files live under `crm/api/src/db/` instead of here: the
CRM API's TypeScript build (`tsconfig.json` with `rootDir: "src"`) and the
Docker build context (`crm/api/`) only see files under `crm/api/`. Keeping
the schema + client inside the API service keeps the build pipeline simple
while preserving the architectural intent — this folder still owns the
migrations and the design contract.

The CRM frontend consumes the API via:
```
crm/js/api-client.js                   ← window.vListingsApi.list(filters)
crm/js/data.js                         ← boot-time fetch into window.LISTING_DATA
```

## One-time local setup

```bash
# Postgres container (already running per docker ps)
docker run -d --rm --name velocity-pg -p 5432:5432 \
  -e POSTGRES_PASSWORD=postgres \
  -v velocity-pg-data:/var/lib/postgresql/data \
  postgres:16

# Create the listings database (once)
docker exec velocity-pg psql -U postgres -c "CREATE DATABASE velocity_listings"

# Run migrations IN ORDER
docker cp listings/db/migrations/0001_listings_init.sql velocity-pg:/tmp/
docker cp listings/db/migrations/0002_seed_demo_listings.sql velocity-pg:/tmp/
docker cp listings/db/migrations/0003_grant_reader_role.sql velocity-pg:/tmp/
docker exec velocity-pg psql -U postgres -d velocity_listings -f /tmp/0001_listings_init.sql
docker exec velocity-pg psql -U postgres -d velocity_listings -f /tmp/0002_seed_demo_listings.sql
docker exec velocity-pg psql -U postgres -d velocity_listings -f /tmp/0003_grant_reader_role.sql

# Verify
docker exec velocity-pg psql -U postgres -d velocity_listings -c "SELECT count(*) FROM listings"
# → 30
```

## Running the CRM API with listings wired

Add `LISTINGS_DATABASE_URL` to the existing CRM API `docker run` command:

```bash
docker run -d --rm --name velocity-api -p 3000:3000 \
  -e DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity" \
  -e PORTFOLIO_DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity_portfolio" \
  -e LISTINGS_DATABASE_URL="postgres://listings_reader:readonly@host.docker.internal:5432/velocity_listings" \
  --add-host=host.docker.internal:host-gateway \
  velocity-crm-api:dev
```

Verify the endpoint:
```bash
curl -s -H "X-Dev-Org-Id: 00000000-0000-0000-0000-000000000001" \
        -H "X-Dev-Agent-Id: 00000000-0000-0000-0000-000000000002" \
     "http://localhost:3000/listings?limit=3" | head
```

## What happens when LISTINGS_DATABASE_URL is unset

The CRM API still starts — but `GET /listings` returns `503 listings_unavailable`. The CRM frontend (data.js boot loader) sees the failure, falls back to the JavaScript const seed, and logs a warning. Everything keeps working; only data freshness suffers.

## Regenerating the seed migration

Whenever the demo listing list changes (e.g., adding addresses to `crm/js/data.js`'s `LISTING_DATA`), update `_generate_seed.js` to match and re-run:

```bash
docker run --rm -v "${pwd_win}:/work" -w /work node:20-alpine \
  node listings/db/migrations/_generate_seed.js > listings/db/migrations/0002_seed_demo_listings.sql
```

(PowerShell on Windows; use `$(pwd)` on macOS/Linux.) Then re-run migration 0002 against `velocity_listings`.

## Migration path to production

When Jeya wires the real listings source:

- **If shape matches**: change `LISTINGS_DATABASE_URL` to the real DB. Done.
- **If real source is an HTTP service**: replace `db/client.ts` with a fetch-based implementation exposing the same `listingsDb` query interface. The CRM API routes (`crm/api/src/routes/listings.ts`) don't need to change.
- **If the schema differs**: update `db/schema.ts` to match the real shape, adjust the SELECTs in `crm/api/src/routes/listings.ts` if column names changed. The frontend should be untouched — it only sees the JSON response.

The local dev DB (`velocity_listings`) can stay around as a fallback for offline work, or be retired once the real source is reliable.
