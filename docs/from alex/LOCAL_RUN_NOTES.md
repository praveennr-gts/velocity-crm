# Running the .NET API locally (notes)

_Last verified: 2026-06-02 on macOS (Apple Silicon), .NET 10.0.108 via Homebrew._

## TL;DR
The API builds and boots cleanly against an isolated local DB, but **agent/contact
endpoints fail** because the local `velocity` dev database has an **older `agents`
table** than this API targets. The API is written against the **staging/prod
`agents` schema**, which no migration in this repo reproduces.

## What works
- `brew install dotnet` → `10.0.108`. Set `export DOTNET_ROOT="/opt/homebrew/opt/dotnet/libexec"`.
- `dotnet build` — clean (0 warnings, 0 errors).
- DB migrations `0012`–`0022` apply via `--migrate-only`.
- API boots on **http://localhost:5225** (Development profile); `/health` → 200; Swagger UI at `/swagger`.
- JWT auth wired correctly (unauthenticated requests → 401).

## Isolated dev DB setup (what was done)
Postgres runs in the `velocity-pg` Docker container (port 5432, user/pass `postgres`).

```bash
# 1. Clone the dev DB into an isolated copy (schema + data)
docker exec velocity-pg psql -U postgres -c "DROP DATABASE IF EXISTS velocity_dotnet;"
docker exec velocity-pg psql -U postgres -c "CREATE DATABASE velocity_dotnet;"
docker exec velocity-pg sh -c "pg_dump -U postgres --no-owner --no-privileges velocity | psql -U postgres -d velocity_dotnet -q"

# 2. Local `velocity` lacks tasks/deals (Node migration never applied) — Jeya's
#    migrations assume they exist. Apply it FIRST so ordering matches deploy:
docker exec -i velocity-pg psql -U postgres -d velocity_dotnet -v ON_ERROR_STOP=1 \
  < crm/db/migrations/0014_notes_tasks_deals.sql

# 3. Apply Jeya's migrations (0012–0022)
cd dotnet-api/src/VelocityCRM.Api
export DOTNET_ROOT="/opt/homebrew/opt/dotnet/libexec"
export ConnectionStrings__Velocity="Host=localhost;Port=5432;Database=velocity_dotnet;Username=postgres;Password=postgres"
dotnet run --no-build -- --migrate-only
```

## Run it
```bash
cd dotnet-api/src/VelocityCRM.Api
export DOTNET_ROOT="/opt/homebrew/opt/dotnet/libexec"
export ConnectionStrings__Velocity="Host=localhost;Port=5432;Database=velocity_dotnet;Username=postgres;Password=postgres"
export Jwt__Secret="dev-local-secret-please-change-32chars-min!"
export Cors__AllowedOrigins="http://localhost:8080,http://localhost:5173,http://localhost:5174"
dotnet run --launch-profile http   # → http://localhost:5225, Swagger at /swagger
```

## ⚠ The blocker: `agents` schema drift
`POST /api/auth/login` (and every agent-backed endpoint) throws:
```
42703: column a.first_name does not exist
```
`CredentialRepository.SelectJoin` reads from `public.agents`:
```
a.first_name, a.last_name, a.record_type, a.crm_enabled,
a.authorize_login_as, a.role_id, a.role_name, a.deleted_at
```
Local `agents` only has: `id, external_id, email, name, created_at, updated_at, org_id`.

**No migration in this repo creates those columns** (checked `dotnet-api/.../Migrations/*`
and all `crm/db/migrations/*`). The API targets the **staging/prod `agents` schema**
(the AWS RDS DB in `appsettings.json`), which has a restructured `agents` table.

### To get data-serving locally, one of:
1. Obtain a schema dump of the **staging `agents`** table (+ related role tables) and
   base `velocity_dotnet` on that instead of the local dev seed. (Faithful.)
2. Run against staging directly (`appsettings.json` RDS host + real password). Not isolated.
3. Add the missing `agents` columns by hand for a throwaway demo + seed a bcrypt login.
   (Quick, but column types are guessed from queries — not authoritative.)
