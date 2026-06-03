# Portfolio DB — Production Deployment & Scale Notes

**Audience:** Jeya (BE / DB engineer joining in ~1 week) and anyone configuring the production deployment of the Portfolio service.

**TL;DR:** The schema is production-ready. The work to handle Sothebys-scale traffic is **operational** — connection pooling, replicas, partitioning, RLS — not schematic. This doc captures the topology we're building toward and the scale checklist Jeya should work through.

---

## What the Portfolio service is (not what its name suggests)

The Portfolio service is the **shared backend for visitor experiences on broker websites**, not a CRM-specific service. It's the lookup point for:

- **Registered visitor accounts** (people who sign up on a broker site to save listings)
- **Saved listings** (visitor-saved or agent-suggested)
- **Saved searches** (with criteria + alert frequency)
- **Email alerts** (the saved-search → daily/weekly digest pipeline)
- **Listing chat** (visitor ↔ agent conversation on a specific property)
- **In-app notifications** (visitor and agent)
- **Multi-tenant sites** (`portfolio_sites` is the root — one row per broker site)

The CRM consumes this data too (so agents can see their visitors' saved searches, suggest listings, chat with visitors), but the CRM is not the primary user of this DB. The visitor-facing broker websites are.

**Why it matters:** the DB sizing, hosting, and scaling decisions should be driven by **visitor traffic to the broker sites**, not by CRM agent count. Sothebys' visitor volume dwarfs the agent volume by orders of magnitude.

## Replacement context: current state vs. target

The Portfolio Postgres DB being built here will **replace an existing MSSQL Server portfolio database** that today supports thousands of broker websites including Sothebys (our largest partner). The cutover plan, data migration strategy, and parallel-run period are out of scope for this doc — those decisions live with Jeya + ops. What this doc covers is the target Postgres design and what needs to be true before traffic moves over.

---

## Target production topology

```
                ┌────────────────────────────────────────────┐
                │  CRM API hosts (multi-region)              │
                │    ↓ DATABASE_URL          → CRM DB         │
                │    ↓ LISTINGS_DATABASE_URL → Listings src   │
                │    ↓ PORTFOLIO_DATABASE_URL→ Portfolio (LISTEN only)
                └─────────┬──────────────────────────────────┘
                          │
       ┌──────────────────┴─────────────────────┐
       │                                        │
       ▼                                        ▼
┌──────────────┐                  ┌────────────────────────────────┐
│ CRM DB       │                  │ Portfolio DB cluster           │
│ (velocity)   │                  │ (portfolio)                    │
│              │                  │ ┌─ Primary (writes)            │
│ Modest:      │                  │ ├─ Read replica (us-east)      │
│ ~tens of     │                  │ ├─ Read replica (us-west)      │
│ agents       │                  │ ├─ Read replica (eu-west)      │
│ per org      │                  │ └─ Read replica (apac)         │
│              │                  │ PgBouncer in front of primary  │
│              │                  │ Partitioned: alert_deliveries, │
│              │                  │   notifications, listing_msgs  │
└──────────────┘                  └────────────────────────────────┘
       ▲                                        ▲
       │                                        │
       │                          ┌─────────────┴─────────────────┐
       │                          │ Portfolio API hosts            │
       │                          │ (multi-region, behind CDN)     │
       │                          └─────────────┬──────────────────┘
       │                                        ▲
       │                          ┌─────────────┴──────────────────┐
       │                          │ Thousands of broker websites    │
       │                          │ (Sothebys, brokerage portals,   │
       │                          │  individual agent sites)        │
       │                          └─────────────────────────────────┘
       │
┌──────┴─────────────┐
│ Agents' browsers   │
│ (Velocity CRM UI)  │
└────────────────────┘
```

### Why separate hosts/clusters

- **Failure isolation:** a runaway agent query on the CRM DB shouldn't slow the visitor experience on a Sothebys listing page.
- **Scale axis is different:** CRM workload is write-heavy from agents; Portfolio is read-heavy from anonymous + registered visitors. Different replica strategies.
- **Compliance footprint:** Portfolio holds visitor PII for thousands of brand sites — may need separate audit / encryption posture from the CRM DB.
- **Cost shape:** CRM can run on a much smaller instance class. Portfolio needs read replicas in regions.

### Cross-DB connection (the one exception)

The CRM API opens a **single dedicated LISTEN connection** to the Portfolio DB so it can receive `pg_notify` events (new chat messages, status changes) and push them to agents via SSE in real time. This is the only direct CRM → Portfolio DB connection.

- Standard Postgres protocol (port 5432) over TLS
- One long-lived connection per CRM API container
- Goes against the Portfolio **primary**, not a read replica (LISTEN/NOTIFY isn't replicated)
- Network requirement: CRM API hosts need outbound TCP 5432 to Portfolio primary
- Failure handling: when the LISTEN connection drops, real-time notifications stop but the CRM keeps working (agents see new chats on next refresh). The bus auto-reconnects on next event poll.

No other cross-DB queries exist. All "joins" between Portfolio data and CRM data happen at the API layer (CRM API calls Portfolio API over HTTP, then merges results in memory).

---

## Scale checklist for Jeya

The schema is correct. The deployment posture needs work. In rough priority order:

### 1. Connection pooling — **PgBouncer in front of Portfolio primary**

Visitor traffic creates many short-lived connections. Postgres struggles past ~200 concurrent connections. PgBouncer in **transaction-pooling mode** lets thousands of clients share a small primary connection pool.

- Deploy PgBouncer as a sidecar to the Portfolio API (or as a dedicated pool host)
- Pool mode: `transaction` (not `session` — saves connections)
- `pool_size` on PgBouncer → backend = small (50-100 per pool host)
- App-side `pg.Pool` `max` can stay modest (~20 per container)
- Watch out: `LISTEN/NOTIFY` requires **session mode**. Run a second PgBouncer instance in session mode just for the CRM API's LISTEN connection, OR have the CRM API bypass PgBouncer and connect direct.

### 2. Read replicas

Visitor-facing reads should hit a regional read replica:
- `GET /saved-listings?accountId=...` (visitor sees their saved properties)
- `GET /saved-searches?accountId=...` (visitor sees their alerts)
- `GET /listing-messages?...` (visitor sees their chat history)
- Listing detail page visits (high volume)

Writes always go to primary:
- Save a listing, send a chat message, register a new user, run an alert pipeline

Replication lag is acceptable (≤5s) for these read paths. The Portfolio API would route based on request type — straightforward middleware change.

### 3. Tenant isolation — **Row-Level Security (RLS)**

Right now tenant isolation is enforced **in application code**: every query filters by `source_site_id` (visitor) or `account_id` chain. That's correct but it's not defense-in-depth.

Add RLS policies so the database **physically refuses** to return rows from another tenant even if app code has a bug:

```sql
-- Example: portfolio_users only visible to its own site's session
ALTER TABLE portfolio_users ENABLE ROW LEVEL SECURITY;
CREATE POLICY users_tenant_isolation ON portfolio_users
  USING (source_site_id = current_setting('app.current_site_id')::uuid);
```

The Portfolio API would `SET LOCAL app.current_site_id = '...'` at the start of every request after resolving the site from the host header. Adds nanoseconds, removes a class of cross-tenant data leak bugs.

### 4. Indexes — composite + JSONB

The migrations include 16 single-column indexes. Once query patterns are established under real traffic, add:

- **Composite indexes** for hot multi-column filters (e.g., `(site_id, account_id, status)` on `saved_listings`)
- **GIN index** on `saved_searches.criteria` (JSONB) so criteria-based queries — "find all searches matching a new listing's attributes" during the alert pipeline — don't scan the table
- **Partial indexes** on common WHERE clauses (e.g., `WHERE deleted_at IS NULL`, `WHERE archived_at IS NULL`)

Check query plans before adding — most won't be needed at small scale.

### 5. Partitioning — historical tables

These three tables grow forever. Partition them by month so old data can be moved off hot storage:

- `alert_deliveries` — every email alert logs a row. Sothebys + thousands of sites + daily alerts = many rows/day.
- `notifications` — same.
- `listing_messages` — chat history, lower volume but still grows.

Postgres native partitioning (declarative range partitions on `sent_at` / `created_at`). New month → new partition automatically via a cron-spawned partition manager.

### 6. Backup + DR

- Daily logical backups (`pg_dump`) — standard
- **Point-in-time recovery** via WAL archiving — required (someone hits the wrong DELETE, we restore to 5 minutes prior)
- Cross-region WAL replication for DR (sister cluster in another region)
- Tested restore drills — quarterly

### 7. Monitoring

- Connection count vs. pool size (alert if PgBouncer pool gets saturated)
- Replication lag (alert > 30s)
- Long-running queries (alert > 5s on read replicas; > 30s on primary)
- Lock waits (alert > 1s)
- Disk usage growth + WAL archive lag
- Per-tenant top-N (which broker sites are sending the most queries? alerts? messages?)

---

## What's already correct (no Jeya intervention needed)

- Schema design — every entity has correct FKs, soft-delete columns, audit timestamps
- Multi-tenant root via `portfolio_sites` — every row chains to a site for isolation
- Auth flows — email/password + OAuth + magic-link tokens all in place
- Alert pipeline data model — `alert_deliveries` records every send with SendGrid id
- pg_notify wiring — triggers already publish events for chat + status changes
- Source attribution — every saved_search and saved_listing knows if it was created by a visitor or an agent

The MSSQL → PostgreSQL migration becomes mostly a data move + connection-string flip, not a redesign.

---

## Open questions for Jeya's first week

1. **Hosting**: RDS for PostgreSQL (managed, auto-failover, IAM auth), Aurora PostgreSQL (read replica scaling), or self-managed on EC2? Most likely RDS for simplicity; Aurora if cross-region read latency matters.
2. **PgBouncer placement**: sidecar on each Portfolio API host, or a small dedicated pool fleet behind an internal NLB?
3. **Site → DB routing**: single primary serving all sites, or sharded by site at some scale threshold? (Postgres can handle Sothebys' volume on a single primary — sharding only if/when needed.)
4. **MSSQL → Postgres migration cutover**: parallel-run + dual-write period, or single-shot with downtime window? Sothebys' tolerance for downtime drives this.
5. **Schema-level vs database-level tenant isolation**: one DB with `site_id` columns (current design), or one schema per major tenant? Single-DB is simpler and what we're building toward; per-schema is a fallback if RLS overhead becomes a problem.

---

## Where to find things

- Schema source of truth: `portfolio/db/migrations/*.sql` (numbered in order)
- Drizzle types: `portfolio/api/src/db/schema.ts`
- API service code: `portfolio/api/src/`
- pg_notify wiring: `portfolio/db/migrations/0002_notify_triggers.sql`
- CRM-side LISTEN: `crm/api/src/lib/events-bus.ts`
- Email alert delivery code: (TBD — Step C-2 / Phase 6b in SESSION_HANDOFF.md, currently deferred)
