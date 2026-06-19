# Velocity CRM — Backend Architecture

**Audience:** Backend developers (.NET · Node.js)  
**Stack:** .NET 10 · Fastify 4 · PostgreSQL 16 · Elasticsearch · Redis · BullMQ  
**Last updated:** 2026-06-15

---

## 1. Overview

The backend is a **dual-API architecture** with a clear division of responsibility:

| API | Technology | Port | Responsibility |
|---|---|---|---|
| **.NET Core API** | ASP.NET Core 10, Dapper | 5100 | **All data operations** — auth, contacts, leads, deals, tasks, activities, listings |
| **Fastify API** | Node.js 20, TypeScript, Drizzle | 3000 | **Async & real-time only** — social media, SSE events, OAuth, scheduled publishing |

**The .NET API is the source of truth for all CRM data.** New endpoints for data operations always go in the .NET API, not Fastify. Fastify handles things that are inherently asynchronous, event-driven, or social-platform-specific.

Both APIs share the same PostgreSQL database but they do **not** call each other — the frontend routes to each independently via nginx.

---

## 2. Repository Layout

```
dotnet-api/
  src/
    VelocityCRM.Api/          ← HTTP layer (controllers, middleware, config)
    VelocityCRM.Core/         ← Business logic (services, interfaces, models)
    VelocityCRM.Data/         ← Data access (repositories, migrations, connection)
  migrations/                 ← Plain SQL migration files

crm/api/
  src/
    server.ts                 ← Fastify app setup + startup
    routes/                   ← Route handlers (14 route files)
    db/                       ← Drizzle ORM schema + pg pool
    lib/                      ← External integrations (Meta, TikTok, Redis, BullMQ)
    workers/                  ← Background job processors
```

---

## 3. .NET API Deep Dive

### 3.1 Three-Layer Architecture

```
┌──────────────────────────────────────┐
│  VelocityCRM.Api  (Web layer)        │
│  • Controllers (HTTP endpoints)      │
│  • Middleware (auth, rate limit)     │
│  • Program.cs (startup, DI)          │
└──────────────┬───────────────────────┘
               │ depends on
┌──────────────▼───────────────────────┐
│  VelocityCRM.Core  (Business logic)  │
│  • Service interfaces + impls        │
│  • Repository interfaces             │
│  • Domain models                     │
│  • Auth logic (TokenService, etc.)   │
└──────────────┬───────────────────────┘
               │ depends on
┌──────────────▼───────────────────────┐
│  VelocityCRM.Data  (Data access)     │
│  • Repository implementations        │
│  • Dapper queries (raw SQL)          │
│  • Migration runner                  │
│  • DbConnectionFactory               │
└──────────────────────────────────────┘
```

**Dependency rule:** `Api` → `Core` → `Data`. `Core` never imports from `Api`. `Data` never imports from `Api` or `Core`. This keeps business logic testable without the HTTP layer.

### 3.2 Controllers

All controllers inherit `ApiControllerBase`, which extracts `OrgId`, `AgentId`, and `Role` from JWT claims and provides the `Paged<T>()` helper for paginated responses.

| Controller | Route prefix | Endpoints |
|---|---|---|
| `AuthController` | `/api/auth` | login, refresh, logout, logout-all, change-password, forgot-password, reset-password, invite, invite/redeem, reissue, me, impersonate, impersonate/redeem |
| `ContactsController` | `/api/contacts` | CRUD + emails, phones, addresses, notes, tags, types, shared-agents, family members, bulk operations, lookups |
| `LeadsController` | `/api/leads` | CRUD + assignment, activities, inquiries, associations, referrals, routing config, floor duty |
| `ActivitiesController` | `/api/activities` | CRUD |
| `DealsController` | `/api/deals` | CRUD |
| `TasksController` | `/api/tasks` | CRUD |
| `CampaignsController` | `/api/contacts/{id}/campaigns` | List campaigns by contact |
| `TeamsController` | `/api/teams` | List, get, create, rename, delete teams; get/add/remove members; set team lead; GET /mine (current user's teams) |
| `EmailOutboxController` | `/api/email` | Send email (`POST /send`), list outbox (`GET /outbox`), cancel (`DELETE /outbox/:id`) — Cc/Bcc supported, transport default `'sendgrid'` |
| `ListingsController` | `/api/listings` | Search (Elasticsearch), filters, get by ID |
| `ListingCrmController` | `/api/listing-crm` | Showings, instructions, notes, expenses |
| `EnterListingsController` | `/api/enter-listings` | Manually-entered inactive listings |
| `LocationController` | `/api/location` | Location suggest (ES + DX taxonomy) |
| `FilesController` | `/api/files` | File upload (20 MB limit, returns public URL) |

### 3.3 Adding a New Endpoint

Follow this sequence:

1. **Model** — Add or reuse a C# class in `VelocityCRM.Core/<Feature>/`:
   ```csharp
   public record MyEntity(Guid Id, Guid OrgId, string Name, DateTimeOffset CreatedAt);
   ```

2. **Repository interface** — In `VelocityCRM.Core/<Feature>/`:
   ```csharp
   public interface IMyEntityRepository
   {
       Task<MyEntity?> GetByIdAsync(Guid id, Guid orgId);
       Task<IEnumerable<MyEntity>> ListAsync(Guid orgId, int from, int to);
       Task<Guid> CreateAsync(MyEntity entity);
   }
   ```

3. **Repository implementation** — In `VelocityCRM.Data/<Feature>/`:
   ```csharp
   public class MyEntityRepository(DbConnectionFactory db) : IMyEntityRepository
   {
       public async Task<MyEntity?> GetByIdAsync(Guid id, Guid orgId)
       {
           using var conn = db.Create();
           return await conn.QueryFirstOrDefaultAsync<MyEntity>(
               "SELECT * FROM public.my_entities WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL",
               new { Id = id, OrgId = orgId });
       }
   }
   ```

4. **Register in DI** — In `Program.cs`:
   ```csharp
   builder.Services.AddScoped<IMyEntityRepository, MyEntityRepository>();
   ```

5. **Controller endpoint** — In `VelocityCRM.Api/Controllers/`:
   ```csharp
   [HttpGet("{id}")]
   public async Task<IActionResult> GetById(Guid id)
   {
       var entity = await repo.GetByIdAsync(id, OrgId);
       return entity is null ? NotFound() : Ok(entity);
   }
   ```

6. **Migration** — Add table in `dotnet-api/src/VelocityCRM.Data/Migrations/NNNN_*.sql` (see Database Architecture doc).

### 3.4 Request/Response Conventions

- **Input DTOs:** C# records or classes in `VelocityCRM.Api/Requests/`. Validated using `[Required]`, `[StringLength]`, etc. Invalid requests return `400 Bad Request` with an `error` field.
- **List endpoints:** Accept `from` (offset) and `to` (limit) query params. Return `{ items, total, from, to }` via `Paged<T>()`.
- **Create endpoints:** Return `201 Created` with the new resource.
- **Update endpoints:** Accept `PATCH` or `PUT`. Return `200 Ok` with updated resource or `204 No Content`.
- **Delete endpoints:** Return `204 No Content`. Hard deletes only when no audit requirement; otherwise set `deleted_at`.
- **Errors:** Always return `{ error: "message" }` in the body. Never expose stack traces.

---

## 4. Authentication System

### 4.1 JWT Access Token

The `.NET API` issues **HS256 JWT** access tokens. All API calls (except anonymous endpoints) require `Authorization: Bearer <token>`.

**Claims included in every access token:**

| Claim | Type | Source |
|---|---|---|
| `sub` | UUID string | `app_user.id` |
| `org_id` | UUID string | `app_user.org_id` |
| `role` | string | `app_user.role` — `owner\|admin\|manager\|agent`. Mapped to `ClaimTypes.Role` so `[Authorize(Roles="owner")]` works natively. |
| `email` | string | `app_user.email` |
| `given_name` | string | `app_user.first_name` |
| `family_name` | string | `app_user.last_name` |
| `record_type` | integer | **DEPRECATED** — `2=agent, 3=admin/broker`. Still emitted for legacy microservice compatibility. Read `role` instead. |
| `crm_enabled` | boolean | whether CRM access is enabled |
| `authorize_login_as` | boolean | whether admins can impersonate |
| `jti` | UUID | unique per token |
| `id_app_user` | integer | legacy platform ID |
| `id_app_user_context` | integer | legacy context ID |
| `authentication_token` | UUID | stable token for legacy services |
| `id_agent` | string | legacy agent key |
| `account_hierarchy` | string | slash-separated ancestor IDs |
| `id_website` | integer | *(only if non-zero)* broker website ID |
| `id_account_group` | integer | *(only if non-zero)* account group ID |
| `id_account` | integer | *(only if non-zero)* account ID |
| `impersonated_by` | UUID | *(only if impersonating)* admin's agent ID |

**Nullable integer claims** (`id_website`, `id_account_group`, `id_account`) are **omitted from the token entirely** when their database value is null or zero. This prevents `0` from propagating into frontend fallback logic.

### 4.2 Authorization Policies

The `role` claim is mapped to `ClaimTypes.Role` in the JWT validation setup (`RoleClaimType = "role"`), so standard ASP.NET role attributes work natively. Two named policies are registered in `Program.cs`:

| Policy | Roles allowed | Usage |
|---|---|---|
| `RequireAdmin` | `owner`, `admin` | User management: invites, impersonation, team CRUD |
| `RequireManager` | `owner`, `admin`, `manager` | Elevated data visibility across assigned teams |
| *(none)* | `owner`, `admin`, `manager`, `agent` | `[Authorize]` — any authenticated user |

```csharp
// Exact role check
[Authorize(Roles = "owner")]

// Owner or admin
[Authorize(Policy = "RequireAdmin")]

// Owner, admin, or manager
[Authorize(Policy = "RequireManager")]

// Any authenticated user
[Authorize]
```

Authorization is **additive**: `owner` satisfies all checks. `admin` satisfies `RequireAdmin` and `RequireManager`. `manager` satisfies only `RequireManager`.

### 4.3 Token Lifetimes

| Token | Default TTL | Configurable |
|---|---|---|
| Access token | 15 minutes (480 min on staging) | `Jwt__AccessTokenLifetimeMinutes` |
| Refresh token | 30 days | `Jwt__RefreshTokenLifetimeDays` |
| Password reset | 60 minutes | `Auth__PasswordResetTokenLifetimeMinutes` |
| Invite | 7 days | `Auth__InviteTokenLifetimeDays` |
| Impersonation | 24 hours | hardcoded in `AuthOptions` |

### 4.3 Auth Flows

#### Login
```
POST /api/auth/login  { email, password }
  → bcrypt verify against auth.credentials
  → check crm_enabled, not deleted
  → GenerateAccessToken(appUser)    ← reads all fields from DB
  → GenerateOpaqueToken()           ← 48 random bytes, base64url
  → hash + store refresh token
  → return TokenPair { accessToken, refreshToken, expiresAt }
```

#### Token Refresh
```
POST /api/auth/refresh  { refreshToken }
  → hash the raw token, look up in auth.refresh_tokens
  → validate: not revoked, not expired
  → revoke old token (revoked_at = now)
  → re-read appUser from DB (picks up any DB changes)
  → issue fresh TokenPair
```

#### Reissue (stale-claim refresh)
```
POST /api/auth/reissue   [Bearer: valid-but-stale-access-token]
  → [Authorize] validates the existing token
  → extract sub (app_user.id) from claims
  → re-read appUser from DB
  → issue fresh TokenPair with current DB values
```

Used by the frontend when it detects that a long-lived session has stale claims (e.g., after a data migration updates `id_app_user`).

#### Password Reset
```
POST /api/auth/forgot-password  { email }
  → always returns 204 (no user enumeration)
  → if email found: generate opaque token, hash+store, send email

POST /api/auth/reset-password  { token, newPassword }
  → hash token, validate against auth.password_reset_tokens
  → mark token used (used_at = now)
  → bcrypt hash new password
  → update auth.credentials, revoke all refresh tokens
```

#### Invite Flow
```
POST /api/auth/invite  { targetAgentId }   [RequireAdmin — owner or admin only]
  → generate opaque invite token, hash+store in auth.invite_tokens
  → send invite email with /set-password?token=<raw>

POST /api/auth/invite/redeem  { token, password }
  → validate + mark used
  → bcrypt hash password
  → activate credential (active=true, email_verified=true)
```

#### Impersonation
```
POST /api/auth/impersonate  { targetAgentId }   [RequireAdmin — owner or admin only]
  → generate single-use impersonate token
  → store in auth.impersonate_tokens with created_by

POST /api/auth/impersonate/redeem  { token }
  → validate + mark used
  → issue TokenPair for target agent
  → JWT includes: impersonated_by = admin's agent_id
```

### 4.4 Auth Key Files

| File | Purpose |
|---|---|
| `VelocityCRM.Core/Auth/TokenService.cs` | JWT generation, opaque token generation, SHA-256 hashing |
| `VelocityCRM.Core/Auth/AuthService.cs` | All auth business logic |
| `VelocityCRM.Core/Auth/IAuthService.cs` | Interface (used for testing/mocking) |
| `VelocityCRM.Data/Auth/CredentialRepository.cs` | DB access for credentials and app_user |
| `VelocityCRM.Data/Auth/TokenRepository.cs` | DB access for all token tables |
| `VelocityCRM.Api/Controllers/AuthController.cs` | HTTP endpoints |

---

## 5. Program.cs — Startup and Middleware

Key things registered in `Program.cs`:

```csharp
// 1. Migration runner (--migrate-only flag)
if (args.Contains("--migrate-only")) { RunMigrations(); return; }

// 2. Services (DI)
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IContactService, ContactService>();
// ... all repos and services

// 3. JWT authentication
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(opts => {
        opts.TokenValidationParameters = new() {
            ValidIssuer = config["Jwt:Issuer"],
            ValidAudience = config["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(config["Jwt:Secret"])),
            ClockSkew = TimeSpan.FromSeconds(30)
        };
    });

// 4. Rate limiting
builder.Services.AddRateLimiter(opts => {
    opts.AddFixedWindowLimiter("auth-sensitive", o => {
        o.PermitLimit = 10; o.Window = TimeSpan.FromMinutes(1);
    });
});

// 5. CORS
builder.Services.AddCors(opts =>
    opts.AddPolicy("VelocityReact", policy =>
        policy.WithOrigins(config["Cors:AllowedOrigins"].Split(','))
              .AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

// 6. Swagger with JWT auth
builder.Services.AddSwaggerGen(c => { /* JWT scheme config */ });

// 7. Dapper global config
DefaultTypeMap.MatchNamesWithUnderscores = true;  // snake_case → PascalCase
SqlMapper.AddTypeHandler(new DateOnlyHandler());

// 8. Dev-only: X-Dev-Org-Id / X-Dev-Agent-Id header bypass
// (allows Fastify dev middleware to call .NET without a real JWT)
```

### Rate Limiting

`[EnableRateLimiting("auth-sensitive")]` is applied to:
- `POST /api/auth/login`
- `POST /api/auth/forgot-password`

10 requests per minute per IP. Returns `429 Too Many Requests` on breach.

---

## 6. Configuration

### 6.1 appsettings.json Structure

```json
{
  "ConnectionStrings": {
    "Velocity": "Host=...;Database=velocity;Username=...;Password=..."
  },
  "Jwt": {
    "Secret": "min-32-chars",
    "Issuer": "velocity-crm",
    "Audience": "velocity-crm",
    "AccessTokenLifetimeMinutes": 15,
    "RefreshTokenLifetimeDays": 30
  },
  "Auth": {
    "AppBaseUrl": "https://velocity.gabriels.net",
    "PasswordResetTokenLifetimeMinutes": 60,
    "InviteTokenLifetimeDays": 7
  },
  "Cors": {
    "AllowedOrigins": "https://velocity.gabriels.net,http://localhost:3000"
  },
  "Elasticsearch": {
    "DefaultUrl": "https://..."
  }
}
```

### 6.2 Environment-Specific Files

| File | When used | In git |
|---|---|---|
| `appsettings.json` | Base — all environments | Yes |
| `appsettings.Development.json` | Local dev | Yes |
| `appsettings.Production.json` | Server | **No** (gitignored) |

Production values (DB password, JWT secret, ES credentials) live only in `appsettings.Production.json` on the server.

### 6.3 Key Environment Variables (Fastify API)

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes (prod) | Shared JWT signing key |
| `PORT` | No | HTTP port (default 3000) |
| `NODE_ENV` | No | `development` or `production` |
| `REDIS_URL` | For social | BullMQ queue backing store |
| `META_APP_ID`, `META_APP_SECRET` | For social | Meta OAuth |
| `TIKTOK_CLIENT_ID`, `TIKTOK_CLIENT_SECRET` | For social | TikTok OAuth |
| `SHOTSTACK_API_KEY` | For video | Video rendering |
| `ANTHROPIC_API_KEY` | For AI | Claude API (AI features) |
| `AZURE_SPEECH_KEY` | For video | Text-to-speech |

---

## 7. Fastify API Deep Dive

The Fastify API handles everything the .NET API doesn't: social media publishing, real-time events, OAuth flows, scheduled background jobs.

### 7.1 Route Files

| Route file | Path prefix | Purpose |
|---|---|---|
| `auth.ts` | `/auth` | Login only (use .NET for refresh/logout) |
| `contacts.ts` | `/contacts` | Contact CRUD + soft-delete (`deleted_at`, `deleted_source`); Recycle Bin restore/permanent-delete |
| `trash.ts` | `/contacts/trash`, `/people/trash` | Recycle Bin: list trash, restore, permanent-delete; purge cron (`workers/trash-purge.ts`) |
| `leads.ts` | `/leads` | Lead CRUD |
| `activities.ts` | `/activities` | Activity CRUD |
| `deals.ts` | `/deals` | Deal CRUD |
| `tasks.ts` | `/tasks` | Task CRUD |
| `notes.ts` | `/notes` | Notes |
| `people.ts` | `/people` | Household sub-people |
| `agents.ts` | `/agents` | Agent lookup |
| `admin.ts` | `/admin` | Admin operations |
| `events.ts` | `/events` | Server-Sent Events stream |
| `social-posts.ts` | `/social-posts` | Social content scheduling |
| `social-accounts.ts` | `/social-accounts` | OAuth token management |
| `oauth.ts` | `/oauth` | OAuth authorize + callback |
| `calendar.ts` | `/calendar` | Calendar |

### 7.2 Authentication in Fastify

Production mode: validates the same JWT secret as .NET (`JWT_SECRET`).

Development mode (no `JWT_SECRET` set): accepts `X-Agent-Id` header and creates a passthrough "token" — **never ship to production**.

### 7.3 Real-Time Events (SSE)

```
GET /events   [Authorization: Bearer token]
  → Returns: text/event-stream
  → Connected to PostgreSQL LISTEN/NOTIFY via events-bus.ts
  → Events emitted: contact:created, lead:assigned, activity:logged, etc.
```

The events bus maintains a dedicated PostgreSQL connection for `LISTEN` and bridges notifications to all connected SSE clients. This is why Fastify — not .NET — handles real-time: persistent connections fit Fastify's async model better.

### 7.4 Social Media Pipeline

```
User creates post in UI
  ↓
POST /social-posts  { platform, content, mediaUrl, scheduledAt }
  → Saved to social_posts table (status = "scheduled")

Scheduled Publish Sweeper (every 30s)
  → Queries: SELECT * FROM social_posts WHERE scheduled_at <= now() AND status = 'scheduled'
  → Enqueues each post to BullMQ "social:publish" queue

Social Publish Worker (BullMQ consumer)
  → Dequeues job
  → Routes to platform publisher (MetaPublisher, TikTokPublisher, etc.)
  → Updates social_posts.status = 'published' | 'failed'

Insights Poller (hourly)
  → Calls Meta/TikTok APIs for engagement metrics
  → Writes to social_post_insights
```

### 7.5 Background Workers

All three workers run in-process with the Fastify server:

| Worker | File | Schedule | Purpose |
|---|---|---|---|
| Social Publish Worker | `workers/social-publish-worker.ts` | BullMQ queue consumer | Publishes queued social posts |
| Scheduled Publish Sweeper | `workers/scheduled-publish-sweeper.ts` | Every 30s (configurable) | Enqueues ready posts |
| Insights Poller | `workers/insights-poller.ts` | Hourly | Fetches platform analytics |

Workers shut down gracefully on SIGTERM — the Fastify server waits for in-flight jobs before exit.

### 7.6 External Integrations

| Service | File | Purpose |
|---|---|---|
| Meta Graph API | `lib/publishers/MetaPublisher.ts` | Facebook/Instagram post publishing |
| TikTok API | `lib/publishers/TikTokPublisher.ts` | TikTok post publishing |
| Shotstack | `lib/shotstack.ts` | Video rendering for social posts |
| Anthropic Claude | `lib/anthropic.ts` | AI-powered content suggestions |
| Azure Speech | `lib/azure-speech.ts` | Text-to-speech for video |

---

## 8. nginx Routing

nginx on the staging server routes traffic to both APIs:

```nginx
# .NET API handles auth
location /api/auth/ {
    proxy_pass http://localhost:5100/api/auth/;
}

# .NET API handles data
location /api/ {
    proxy_pass http://localhost:5100/api/;
}

# Fastify handles async/real-time
location /events {
    proxy_pass http://localhost:3000/events;
    proxy_set_header Connection "";
    proxy_buffering off;         # SSE: disable buffering
    proxy_cache off;
    chunked_transfer_encoding on;
}

location /social-posts {
    proxy_pass http://localhost:3000/social-posts;
}

# Next.js frontend handles everything else
location / {
    proxy_pass http://localhost:4000;
}
```

The exact routing is defined in `/etc/nginx/sites-available/velocity.gabriels.net` on the server.

---

## 9. Local Development Setup

### 9.1 Prerequisites

- .NET 10.0 SDK (`dotnet --version` should show `10.x`)
- Node.js 20+ (`node --version` should show `v20.x`)
- PostgreSQL 16 (local or AWS RDS)
- Redis (optional — only needed for social media features)

### 9.2 Running the .NET API

```bash
cd dotnet-api/src/VelocityCRM.Api

# Copy development settings template
cp appsettings.Development.json.example appsettings.Development.json
# Fill in: ConnectionStrings, Jwt:Secret, etc.

dotnet run
# .NET API starts on http://localhost:5100
# Swagger UI: http://localhost:5100/swagger
```

For local dev, access token lifetime is typically 60 minutes (set in `appsettings.Development.json`).

### 9.3 Running the Fastify API

```bash
cd crm/api
npm install

# Create .env.local
cp .env.example .env.local
# Fill in: DATABASE_URL, JWT_SECRET (must match .NET), PORT=3000

npm run dev
# Fastify starts on http://localhost:3000
# Health check: http://localhost:3000/health
```

### 9.4 Testing Auth in Swagger

1. Go to `http://localhost:5100/swagger`
2. Use `POST /api/auth/login` with valid credentials
3. Copy the `accessToken` from the response
4. Click **Authorize** in Swagger, paste `Bearer <token>`
5. All subsequent requests include the token

### 9.5 Development Database

Both APIs can point to the shared AWS RDS dev instance. Ask the team lead for the connection string. Alternatively, run local PostgreSQL 16 and run migrations:

```bash
dotnet run -- --migrate-only
```

---

## 10. Build and Deployment

### 10.1 Deploy Script

Push code and trigger deploy in one step:

```bash
# On your local machine (Windows)
cd H:\CRM\Velocity\app
git add -A && git commit -m "your message"
git push origin develop

# SSH to server and run deploy
ssh jeyam@172.18.56.46
SUDO_PASS='...' bash ~/velocity-scripts/deploy.sh staging
```

The deploy script automatically detects which components changed and rebuilds only what's necessary:

| Changed files | Action |
|---|---|
| `dotnet-api/src/**` | `dotnet publish -r linux-x64 --self-contained` + restart `velocity-dotnet` |
| `crm/api/src/**` | `npm run build` + restart `velocity-crm` |
| `velocity-nextjs/**` | `yarn build` + restart `velocity-react` |
| `migrations/*.sql` | run `--migrate-only` |

### 10.2 .NET API Build

```bash
dotnet publish src/VelocityCRM.Api/VelocityCRM.Api.csproj \
  -c Release -r linux-x64 --self-contained true \
  -o /tmp/dotnet-publish-new

sudo cp -r /tmp/dotnet-publish-new/* /opt/velocity-crm-dotnet/
sudo systemctl restart velocity-dotnet
```

Output: self-contained binary (~109 MB), includes .NET 10 runtime. No .NET SDK needed on the server.

### 10.3 Systemd Services

| Service | Binary | Port | Env file |
|---|---|---|---|
| `velocity-dotnet` | `/opt/velocity-crm-dotnet/VelocityCRM.Api` | 5100 | `/etc/velocity-dotnet.env` |
| `velocity-crm` | `node /opt/velocity-crm/dist/server.js` | 3000 | `/etc/velocity-crm.env` |

### 10.4 Health Checks

```bash
# .NET API
curl http://localhost:5100/health
# → { "status": "ok", "utc": "2026-06-15T..." }

# Fastify API
curl http://localhost:3000/health
# → { "status": "ok", "db": 1 }
```

### 10.5 Viewing Logs

```bash
# .NET API
journalctl -u velocity-dotnet -n 100 --no-pager -f

# Fastify API
journalctl -u velocity-crm -n 100 --no-pager -f

# nginx
sudo tail -f /var/log/nginx/error.log
```

---

## 11. Key Patterns and Rules

### Always go to .NET for new data endpoints

If you're adding an endpoint that reads or writes CRM data (contacts, leads, listings, users, etc.), it goes in the .NET API. Fastify is for social media, real-time, and async processing only.

### Never put business logic in controllers

Controllers call services or repositories. Services contain business logic. Repositories contain SQL. Keep this boundary strict.

### Always scope queries to org_id

```csharp
// Correct
"SELECT * FROM public.contacts WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL"

// Wrong — allows cross-tenant data access
"SELECT * FROM public.contacts WHERE id = @Id"
```

### Fail loudly — never silent fallbacks

If a required value is missing (e.g., session expired, missing auth), return a clear `4xx` error with an actionable message. Never silently reroute, default to a wrong value, or return empty data when the real problem is auth.

### Never commit sensitive files

```
*.pfx, *.p12                    — never
appsettings.Production.json     — never
.env.local                      — never
docs/ssl_cert/                  — never
```

---

## 12. Common Developer Tasks

### Add a new API endpoint (quick reference)

```
1. Add model in VelocityCRM.Core/<Feature>/
2. Add interface in VelocityCRM.Core/<Feature>/
3. Add Dapper implementation in VelocityCRM.Data/<Feature>/
4. Register in Program.cs builder.Services.AddScoped<I..., ...>()
5. Add action in controller (inherit ApiControllerBase)
6. Write migration if new table needed
```

### Debug a 401 from the .NET API

```bash
# Check if token is expired
# Decode JWT at jwt.io and check exp claim

# Check if JWT_SECRET matches between .NET and caller
grep Jwt__Secret /etc/velocity-dotnet.env

# Check if user is active in DB
psql -c "SELECT active, crm_enabled, deleted_at FROM public.app_user WHERE email='...'"
```

### Check which migrations have run

```bash
psql -c "SELECT version, applied_at FROM public.schema_migrations ORDER BY applied_at"
```

### Rotate JWT secret

1. Update `appsettings.Production.json` with new secret
2. Update `JWT_SECRET` in Fastify env
3. Update `NEXTAUTH_SECRET` equivalent in Next.js env  
4. Restart all services — **all existing sessions will be invalidated**
