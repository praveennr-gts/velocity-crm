# Velocity CRM — Database Deploy Runbook

Self-contained instructions for deploying the CRM database. Targets PostgreSQL 16+ on AWS RDS, RDS Aurora, or any other Postgres host. No vendor dependencies.

## What's in this folder

```
db/
├── migrations/
│   ├── 0001_init.sql                        ← schema, catalogs, FTS, BRIN
│   ├── 0002_org_scoping.sql                 ← multi-tenant org_id
│   └── 0003_soft_deletes_and_audit.sql      ← soft delete + audit log
├── connect.sh                               ← psql wrapper
├── README.md                                ← dev setup
└── DEPLOY.md                                ← this file
```

Migrations are forward-only and idempotent at the version level (each records itself in `schema_migrations`). Apply in numeric order.

## Production deploy (AWS RDS)

### 1. Provision the database

- **Engine:** PostgreSQL 16.x (latest minor).
- **Instance:** start with `db.m6g.large` (Graviton, 2 vCPU / 8 GB) for staging; size up for prod based on load.
- **Storage:** gp3, 100 GB starting, autoscaling enabled to 1 TB.
- **High availability:** Multi-AZ deployment.
- **Backups:** automated, 7-day retention minimum (30 days recommended for prod).
- **Encryption:** at rest (AWS-managed KMS key) and in transit (force `rds.force_ssl=1`).
- **Networking:** private subnet, security group allowing only the API tier on port 5432. Do not expose to the internet.
- **Connection pooling:** enable **RDS Proxy** in front of the instance — required at thousands of users to avoid exhausting Postgres `max_connections`.

Capture the resulting connection string (the proxy endpoint, not the instance endpoint).

### 2. Apply migrations

From a host with `psql` and network reach to the proxy:

```bash
export DATABASE_URL='postgres://USER:PASS@PROXY-ENDPOINT:5432/velocity'

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0001_init.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0002_org_scoping.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0003_soft_deletes_and_audit.sql
```

Verify:

```bash
psql "$DATABASE_URL" -c "SELECT version, applied_at FROM schema_migrations ORDER BY applied_at;"
```

Expected output: three rows, one per migration.

### 3. Post-deploy checks

```sql
-- Tables (expect 14)
SELECT count(*) FROM information_schema.tables WHERE table_schema='public';

-- Indexes (expect ~60)
SELECT count(*) FROM pg_indexes WHERE schemaname='public';

-- Extensions
SELECT extname FROM pg_extension WHERE extname IN ('pgcrypto','pg_trgm');
```

## Hand-off checklist for the dev team

When the DB is in RDS and the API is being built, confirm with developers:

- [ ] `DATABASE_URL` (proxy endpoint, not instance) is in their secret manager.
- [ ] App-level scoping query template: `WHERE org_id = $1 AND agent_id = $2 AND deleted_at IS NULL`.
- [ ] JWT contract — claims (`sub` for agent_id, `org` for org_id) and the JWKS URL of the host platform's identity provider. Replace these with whatever the host platform actually uses.
- [ ] All mutations write a row to `audit_events` (action, before, after, metadata).
- [ ] Soft delete is the default; hard delete only via a retention reaper run by ops.
- [ ] The `contacts.search_tsv` column is auto-maintained — never write to it directly. Always search via `WHERE search_tsv @@ to_tsquery('english', $query)` for FTS or `WHERE name ILIKE $pattern` (uses the `pg_trgm` index) for substring search.

## Rollback

Migrations are forward-only by design. To roll back, restore from the most recent automated RDS snapshot taken before the migration was applied. Do not write down-migrations — they accumulate untested code paths and risk schema drift. AWS automated snapshots provide point-in-time recovery to any second within the retention window.

## Future migrations

New files land in `db/migrations/` numbered `NNNN_short_description.sql`, applied in order with `psql -f`. Each file:

- Begins with `BEGIN;`, ends with `COMMIT;`.
- Records itself: `INSERT INTO schema_migrations (version, description) VALUES (...)`.
- Uses `IF NOT EXISTS` / `DROP ... IF EXISTS` where idempotency matters.
- Documents intent in a header comment.

Once the team adopts an ORM (Drizzle is the recommended path), migration tracking moves to `__drizzle_migrations` and the runner takes over.
