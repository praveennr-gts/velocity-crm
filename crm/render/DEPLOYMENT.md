# Production deployment — Velocity Render

This guide is for deploying the Velocity render pipeline to the
**32-core data center servers**. The dev compose file in `crm/`
works well for local development but uses defaults that don't take
advantage of high-core-count hosts.

## Architecture target

```
                                ┌──────────────────────────┐
   Frontend  ──┐                │   Data center server A   │
   API       ──┼─→  Redis ──────┤   (32 cores, 64 GB RAM)  │
   Workers ────┘                │                          │
                                │  8 × render-worker       │
                                │  Each: 4 frame parallel  │
                                │  Total: 32 cores used    │
                                └──────────────────────────┘

   For more throughput:
                                ┌──────────────────────────┐
                                │   Data center server B   │
                                │   (32 cores, 64 GB RAM)  │
                                │                          │
                                │  8 × render-worker       │
                                └──────────────────────────┘

   Both servers' workers consume from the SAME Redis queue. Add
   server C, D, E by repeating the pattern — no orchestration
   changes, just `docker compose up` on each host.
```

## Sizing rules of thumb

**One server, one job at a time, all cores per job (fastest single render)**
```
RENDER_WORKERS_PER_HOST=1
RENDER_CONCURRENCY=24       # leave 8 cores for OS, Chrome overhead, mux
```
Renders complete in ~8-12 seconds. Throughput: ~5-7 renders/minute.

**One server, lots of agents, balanced (best for production)**
```
RENDER_WORKERS_PER_HOST=4
RENDER_CONCURRENCY=8        # 4 workers × 8 cores = 32 cores
```
Each render takes ~15-20 seconds. Throughput: ~12-16 renders/minute.

**One server, burst absorption (many agents click at once)**
```
RENDER_WORKERS_PER_HOST=8
RENDER_CONCURRENCY=4        # 8 workers × 4 cores = 32 cores
```
Each render takes ~25-30 seconds. Throughput: ~16-20 renders/minute.
Queue absorbs bigger bursts because more workers means more
concurrent jobs (just slower each).

For Velocity's scale (1k–10k agents, ~5 posts/agent/week ≈ 5k-50k
renders/month, peaks of ~50-200 simultaneous), the **balanced**
configuration on **2 servers** handles peak load comfortably with
headroom.

## Step-by-step deployment

### Prerequisites on each server

- Docker 24+ + Docker Compose v2 plugin
- Ports 6379 (Redis), 5432 (Postgres), 3000 (API), 8000 (frontend),
  8080-8089 (worker health endpoints, one per replica) — internal
  network only; only 8000 (frontend) needs external exposure via
  the company load balancer
- Access to the listings DB (read-only is enough)

### Initial setup (first server)

```bash
# 1. Clone the repo
git clone <repo-url> /opt/velocity-crm
cd /opt/velocity-crm/crm

# 2. Create production .env (copy + edit)
cp .env.example .env
vim .env
# Fill in: RENDER_ENGINE=remotion
#          RENDER_WORKERS_PER_HOST=4
#          RENDER_CONCURRENCY=8
#          SHOTSTACK_API_KEY=... (or leave blank)
#          AZURE_SPEECH_KEY=...
#          AZURE_SPEECH_REGION=eastus
#          STORAGE_BACKEND=r2          (production — R2 instead of local)
#          R2_ACCOUNT_ID=...
#          R2_ACCESS_KEY_ID=...
#          R2_SECRET_ACCESS_KEY=...
#          R2_BUCKET=velocity-renders
#          R2_PUBLIC_BASE_URL=https://cdn.velocity-crm.com

# 3. Build images (one-time, ~3 min on a 32-core box)
docker compose build

# 4. Bring up the full stack with 4 workers
docker compose up -d --scale render-worker=4

# 5. Confirm everything is healthy
docker compose ps
# Expect: velocity-pg, velocity-redis, velocity-api, velocity-frontend
#         all healthy, 4 × crm-render-worker-N showing healthy

# 6. Test a render
curl -X POST http://localhost:3000/social-posts/<post-id>/render \
  -H "X-Dev-Org-Id: ..." \
  -H "X-Dev-Agent-Id: ..."
# Should return {"jobId":"1","engine":"remotion"} immediately
# Watch logs: docker compose logs -f render-worker
# A 30s video should render in ~15-20 seconds on the 32-core host
```

### Adding more workers (same host)

```bash
docker compose up -d --scale render-worker=8
# Or to scale down:
docker compose up -d --scale render-worker=2
```

Compose handles graceful add/remove. New workers pick up jobs from
the shared Redis queue within seconds. Removed workers finish any
in-flight job before shutting down.

### Adding a second server

The architecture is "Redis is the source of truth — anyone with
network access can be a worker." For server B:

```bash
# On server B: clone the repo, same setup
cd /opt/velocity-crm/crm

# In .env, point at server A's Redis + Postgres instead of bringing
# up local copies. Only the worker service is needed.
vim .env
# REDIS_URL=redis://<server-a-host>:6379
# DATABASE_URL=postgres://postgres:<pw>@<server-a-host>:5432/velocity

# Bring up only the worker service
docker compose up -d --scale render-worker=4 render-worker
```

The workers on server B will start pulling jobs from server A's
Redis. No changes needed on server A — Redis happily accepts more
consumers.

### Migrating storage to R2

In `.env`:
```bash
STORAGE_BACKEND=r2
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=velocity-renders
R2_PUBLIC_BASE_URL=https://cdn.your-domain.com
```

Then restart workers:
```bash
docker compose up -d --no-deps --build render-worker
```

The storage layer is already abstracted — code change is zero. The
frontend `velocity-renders` volume becomes unused.

## Monitoring + observability

Each worker exposes a health + metrics endpoint:

```bash
# Health (used by Docker healthcheck)
curl http://<host>:8080/health
# {"ok":true,"uptimeSec":12345}

# Metrics (scrape from Prometheus, Datadog, etc.)
curl http://<host>:8080/metrics
# {
#   "uptimeSec": 12345,
#   "activeJobs": 1,
#   "completedJobs": 2387,
#   "failedJobs": 4,
#   "queue": {
#     "waiting": 3,
#     "active": 4,
#     "delayed": 0,
#     "failed": 12,
#     "completed": 9542
#   }
# }
```

In production, set up:
- **Alert on queue.waiting > 50** for more than 5 minutes → scale up workers
- **Alert on queue.failed deltas** → investigate render failures
- **Track p50/p95 render time** by parsing worker log lines

## Failure modes + recovery

| Failure | What happens | Action |
|---------|--------------|--------|
| Single worker crashes | BullMQ requeues its in-flight job. Compose restarts the worker (`restart: unless-stopped`). | None needed — automatic. |
| All workers on a host die | Jobs queue up. When workers come back they drain. Frontend's 90-second spinner ages out, agents see "Retry render". | Bring workers back: `docker compose up -d`. |
| Redis crashes | API can't enqueue (returns 503). In-flight job state lost. | Restart Redis. Failed renders are surfaced to agents via the existing retry UI. |
| Postgres crashes | Worker can't update post rows. Render still produces an MP4 but it doesn't link to the post. | Restart Postgres. Re-trigger renders for the affected posts. |
| Out of disk | Render writes to /tmp + storage volume. If either is full, renders fail. | `docker system prune --volumes`; ensure log rotation is configured. |
| One photo URL down | photo-cache.ts writes a black placeholder for that index; render proceeds. | None — degrades gracefully. |

## Capacity planning

Approximate render throughput per 32-core server with the
**balanced** profile (4 workers × 8 concurrency):

- Single render time: ~15-20 seconds
- Concurrent renders: 4 at a time
- Per-server throughput: ~12-16 renders/minute = 720-960/hour

For Velocity at projected scale:

| Active agents | Renders/month | Peak/minute | Servers needed |
|---------------|--------------|-------------|----------------|
| 100 | 2,000 | ~5 | 1 server (idle most of the time) |
| 1,000 | 20,000 | ~30 | 1 server (50% utilized at peak) |
| 5,000 | 100,000 | ~100 | 2 servers (balanced) |
| 10,000 | 200,000 | ~150 | 2-3 servers (with headroom for bursts) |
| 50,000 | 1M | ~500 | 5-6 servers, OR migrate to Lambda |

Lambda is the right call above 10k agents purely on cost — at that
volume the per-render Lambda cost (~$0.01) is the same as the
amortized data-center cost, but Lambda eliminates the ops burden
entirely.

## Rollback to Shotstack

If anything in the Remotion path misbehaves and you need to roll
back instantly without redeploying:

```bash
# Edit .env on each host:
sed -i 's/RENDER_ENGINE=remotion/RENDER_ENGINE=shotstack/' .env

# Restart only the API container (workers stay running, just won't
# receive new jobs):
docker compose up -d --no-deps api
```

API now uses the legacy Shotstack submission. Both paths compile in;
the env flag picks at runtime. Reverse the change to switch back.

## Updating the renderer in production

```bash
# On each host:
cd /opt/velocity-crm
git pull
cd crm
docker compose build render-worker
docker compose up -d --no-deps render-worker
# Workers replace one at a time; in-flight jobs complete on the
# old container before shutdown.
```

For zero-downtime deploys with a load balancer in front of the API,
also do `docker compose up -d --no-deps api` after pulling — but
ONLY one host at a time, so the load balancer always has a live API
to route to.
