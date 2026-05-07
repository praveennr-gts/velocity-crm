# Velocity CRM — API

HTTP API for the Velocity CRM. Fastify on Node 20, Drizzle ORM on Postgres, JWT auth against the host platform's identity provider. Stateless, horizontally scalable, intended to run on AWS ECS Fargate behind an ALB in production.

## Stack

| Layer | Choice | Rationale |
|---|---|---|
| Runtime | Node 20 | Native ESM, `fetch`, top-level await, fast startup. |
| HTTP | Fastify 4 | Schema-first, type-safe, ~3x faster than Express, well-maintained. |
| Validation | Zod via `fastify-type-provider-zod` | Single schema doubles as input validator + TS types + OpenAPI source. |
| ORM | Drizzle | Type-safe SQL, no runtime overhead, easy to drop down to raw `sql\`...\`` when needed. |
| Driver | `pg` (node-postgres) | Standard, RDS Proxy-compatible. |
| Auth | `jose` (JWT verification) | Standards-compliant JWKS retrieval and validation. |
| Logging | Pino (built into Fastify) | Structured JSON logs; pretty-printed in dev via `pino-pretty`. |
| Security | `@fastify/helmet`, `@fastify/cors` | Standard hardening from day one. |

## Layout

```
api/
├── package.json
├── tsconfig.json
├── Dockerfile                  multi-stage build, non-root runtime, healthcheck
├── .env.example                template — copy to .env locally
├── README.md                   this file
├── DEPLOY.md                   AWS ECS deployment runbook
└── src/
    ├── server.ts               Fastify entry, plugin wiring, graceful shutdown
    ├── lib/
    │   └── env.ts              Zod-validated env config, fail-fast on bad config
    ├── db/
    │   ├── client.ts           pg.Pool + Drizzle instance
    │   └── schema.ts           Drizzle schema (mirrors db/migrations)
    ├── middleware/
    │   └── auth.ts             JWT validation + tenant-scope extraction
    └── routes/
        └── contacts.ts         GET /contacts, GET /contacts/:id
```

## Local development

The API runs in Docker against the local Postgres container started by `db/`.

### One-time

```bash
# build the image
cd api
docker build -t velocity-crm-api:dev .
```

### Run

```bash
docker run --rm --name velocity-api \
  -p 3000:3000 \
  -e DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity" \
  --add-host=host.docker.internal:host-gateway \
  velocity-crm-api:dev
```

`host.docker.internal` resolves to the host machine, so the API container reaches the Postgres container's published port `5432`.

### Test

```bash
# health check (public)
curl http://localhost:3000/health
# → {"status":"ok","db":true}

# list Hot contacts (dev-mode auth via headers)
curl -s "http://localhost:3000/contacts?status=Hot&limit=5&sort=score&dir=desc" \
  -H "X-Dev-Org-Id: 00000000-0000-0000-0000-000000000001" \
  -H "X-Dev-Agent-Id: 00000000-0000-0000-0000-000000000002"

# full-text search
curl -s "http://localhost:3000/contacts?search=condo" \
  -H "X-Dev-Org-Id: 00000000-0000-0000-0000-000000000001" \
  -H "X-Dev-Agent-Id: 00000000-0000-0000-0000-000000000002"
```

## Authentication

The auth middleware operates in two modes.

### Production: JWT

Set `JWT_JWKS_URL` to the host platform's JWKS endpoint and `JWT_ISSUER` to its expected `iss` claim. Every request must carry `Authorization: Bearer <token>`. The middleware:

1. Fetches the JWKS (cached).
2. Verifies signature, issuer, audience, and expiry.
3. Extracts `org_id` from the configurable `JWT_ORG_CLAIM` (default: `org`) and `agent_id` from `JWT_AGENT_CLAIM` (default: `sub`).
4. Attaches `request.scope = { orgId, agentId }` for routes to use.

### Dev: header-based

When `JWT_JWKS_URL` is empty (the default in `.env.example`), the middleware accepts `X-Dev-Org-Id` and `X-Dev-Agent-Id` headers instead. **Never use this in production.** A startup log warns when dev mode is active.

## Tenant scoping

Every route reads `request.scope` and adds `WHERE org_id = $1 AND agent_id = $2 AND deleted_at IS NULL` to its query. There is no way to forget this — the auth middleware sets it on every authenticated request, and route handlers destructure it explicitly. RLS at the database layer is intentionally not configured yet; it can be layered on later as defense-in-depth without code changes.

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Service identity. Public. |
| `GET` | `/health` | Liveness + DB reachability. Public. Used by ECS / ALB health checks. |
| `GET` | `/contacts` | List. Query params: `status`, `search` (FTS), `sort`, `dir`, `limit`, `offset`. |
| `GET` | `/contacts/:id` | Single contact. |
| `POST` | `/contacts` | Create. Returns 201 + body. |
| `PATCH` | `/contacts/:id` | Partial update. Returns the updated row. |
| `DELETE` | `/contacts/:id` | Soft delete (sets `deleted_at`). Returns 204. |
| `GET` | `/activities` | List. Filters: `contactId`, `type`, `status`, `from`, `to`. |
| `GET` | `/activities/:id` | Single activity. |
| `POST` | `/activities` | Create. |
| `PATCH` | `/activities/:id` | Partial update. |
| `DELETE` | `/activities/:id` | Soft delete. |
| `GET` | `/leads` | List. Filters: `status`, `source`. |
| `GET` | `/leads/:id` | Single lead. |
| `POST` | `/leads` | Create (requires at least one of name/email/phone). |
| `PATCH` | `/leads/:id` | Partial update. |
| `DELETE` | `/leads/:id` | Soft delete. |

Every mutation writes a corresponding row to `audit_events` capturing actor, request id, IP, user-agent, route, and before/after snapshots. The audit table has a trigger that rejects UPDATE/DELETE — append-only by design.

## Production

See `DEPLOY.md` for the AWS ECS Fargate deploy runbook.
