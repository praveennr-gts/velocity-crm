# Portfolio Service

The Portfolio service owns **saved searches**, **saved listings**, and **email alerts** — the property-search persistence layer that's shared between the Velocity CRM and the public broker / agent websites.

## Status: Scoping (not yet implemented)

This folder is currently scaffolding. The Portfolio service is on the project roadmap but hasn't been built yet. See `../docs/` for any project plan PDFs that include Portfolio scope.

The current Portfolio data lives in a Microsoft SQL Server database supporting the agent / broker websites. This project will:

1. Design a PostgreSQL-native schema mirroring (and modernizing) the existing MS SQL tables
2. Build Drizzle migrations + a separate connection layer
3. ETL the existing data from MS SQL → PostgreSQL
4. Expose a REST API that both CRM and websites consume
5. Wire the CRM's Listings and Portfolio tabs to the new service

## Why a separate folder

The Portfolio database may eventually be deployed to its own PostgreSQL server, separate from the CRM database. Keeping its schema, migrations, and connection code in this folder (rather than mixed into `crm/`) means:

- The partition is obvious to anyone walking into the project
- Splitting to a separate Postgres instance later is just an env-var change (`PORTFOLIO_DATABASE_URL`)
- Eventually this folder could become its own Git repo / its own deployable

## Planned structure

```
portfolio/
  README.md                          ← (this file)
  db/
    migrations/                      ← Independent migration sequence
      0001_portfolio_init.sql
      0002_saved_searches.sql
      0003_saved_listings.sql
      0004_email_alerts.sql
      ...
    schema.ts                        ← Drizzle schema for Portfolio tables
    client.ts                        ← Portfolio DB connection (env-var driven)
  etl/
    mssql-to-postgres.ts             ← One-time data migration script
    README.md                        ← How to run the ETL
  api/                               ← (Future) Portfolio routes
    saved-searches.ts
    saved-listings.ts
    email-alerts.ts
```

## Key decisions to make before build

1. **Authentication mapping** — agents in CRM have an internal `agent_id`; agents on websites may have a different identity. How do they map? See the ARCHITECTURE notes when the build starts.
2. **Visibility** — saved searches / alerts created on the website should be visible to the agent in the CRM, and vice versa. The schema needs a unified ownership model.
3. **Email alert delivery** — Portfolio currently triggers emails. Decide whether to keep that responsibility in the new service or delegate to a separate notification service.

## Connection environment variable

When this service is built:

```
PORTFOLIO_DATABASE_URL=postgres://user:pass@host:5432/velocity_portfolio
```

In dev, this can point to the same Postgres instance as the CRM (just a different database). In production, it can point to a separate server. Code should not assume same-server.
