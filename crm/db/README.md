# Velocity CRM — Database

PostgreSQL 16 schema for an enterprise multi-tenant real-estate CRM. Plain DDL, no vendor lock-in. Targets local Docker for development; AWS RDS for production (see `DEPLOY.md`).

## Contents

```
db/
├── migrations/
│   ├── 0001_init.sql                            Schema + catalogs + FTS + BRIN
│   ├── 0002_org_scoping.sql                     Multi-tenant org_id
│   ├── 0003_soft_deletes_and_audit.sql          deleted_at + audit_events
│   └── 0004_dismissed_provider_contacts.sql     Per-agent sync dismissed blocklist
├── connect.sh                              psql wrapper using db/.env
├── README.md                               this file
└── DEPLOY.md                               production deploy runbook
```

## Quick start (local Docker)

```bash
# 1. Start Postgres
docker run -d --name velocity-pg \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=velocity \
  -p 5432:5432 \
  postgres:16

# 2. Apply migrations (in order)
docker cp db/migrations/0001_init.sql                velocity-pg:/tmp/m.sql && docker exec velocity-pg psql -U postgres -d velocity -v ON_ERROR_STOP=1 -f /tmp/m.sql
docker cp db/migrations/0002_org_scoping.sql         velocity-pg:/tmp/m.sql && docker exec velocity-pg psql -U postgres -d velocity -v ON_ERROR_STOP=1 -f /tmp/m.sql
docker cp db/migrations/0003_soft_deletes_and_audit.sql velocity-pg:/tmp/m.sql && docker exec velocity-pg psql -U postgres -d velocity -v ON_ERROR_STOP=1 -f /tmp/m.sql
docker cp db/migrations/0004_dismissed_provider_contacts.sql velocity-pg:/tmp/m.sql && docker exec velocity-pg psql -U postgres -d velocity -v ON_ERROR_STOP=1 -f /tmp/m.sql

# 3. Verify
docker exec velocity-pg psql -U postgres -d velocity -c "\dt"
```

Connection string for tooling: `postgres://postgres:postgres@localhost:5432/velocity`.

If you have psql installed natively (`winget install -e --id PostgreSQL.PostgreSQL.16` on Windows), drop the connection string into `db/.env` and use the `connect.sh` wrapper:

```bash
echo 'DATABASE_URL=postgres://postgres:postgres@localhost:5432/velocity' > db/.env
./db/connect.sh                       # interactive shell
./db/connect.sh -c "\dt"              # one-off query
```

## Schema overview

```
organizations          ← tenant root (mirrors host platform's tenant id)
  └── agents           ← CRM users (identity owned by host platform)
       ├── tags / groups / sources / contact_types   per-agent catalogs
       ├── contacts                                  contact records
       │     └── people                              sub-contacts in households
       ├── activities                                calls, tours, meetings, email, text
       ├── attachments                               file metadata
       ├── leads                                     inbound web leads
       └── sync_state                                provider sync cursors

audit_events           ← append-only mutation log (cross-cutting)
schema_migrations      ← migration version history
```

Every per-tenant table carries `(org_id, agent_id)`. Hot indexes are composite leading with `org_id` and partial on `WHERE deleted_at IS NULL` to keep live-row queries cheap regardless of soft-deleted history.

## Design principles

- **Plain Postgres.** No vendor extensions. Portable to AWS RDS / Aurora / any host.
- **Forward-only migrations.** Numbered, idempotent at the version level via `schema_migrations`.
- **Tenant scope first.** Every query filters by `org_id`. RLS can be layered on later as defense-in-depth without schema changes.
- **CHECK constraints on system enums.** Bad data caught at the DB.
- **Generated `tsvector` columns** for FTS — computed once on write, GIN-indexed.
- **BRIN indexes on time-series columns** (`activities.dt`, `audit_events.ts`) for fast retention scans and range queries on append-mostly data.
- **Soft delete by default.** Hard delete only via a scheduled retention reaper.
- **Append-only audit log.** Triggers reject UPDATE/DELETE on `audit_events`.

## Production deploy

See `DEPLOY.md`.
