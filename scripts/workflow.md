# Velocity CRM — Git & Deploy Workflow

## Architecture

```
Your Windows machine  →  GitHub (jeya-dotnet-api)  →  Linux Server (172.18.56.46)
     push.sh                  sync-main.sh               deploy.sh
```

**Server:** Rocky Linux 9 · `jeyam@172.18.56.46` · password: `Jey@m@2026`
**Repo:** `git@github.com:Gabriels-Technology-Solutions/velocity-crm.git`
**Your branch:** `jeya-dotnet-api`  |  **Mike's branch:** `main`

---

## Scripts

| Script | Run on | Purpose |
|--------|--------|---------|
| `push.sh` | Windows (Git Bash) | Commit your changes and push to GitHub |
| `sync-main.sh` | Windows (Git Bash) | Merge Mike's `main` changes into your branch |
| `deploy.sh` | Linux server (SSH) | Pull from GitHub and rebuild what changed |
| `server-setup.sh` | Linux server (SSH) | One-time setup (git, .NET SDK, clone repo) |

---

## Scenario 1 — You made code changes

```bash
# 1. Push to GitHub  (Git Bash, Windows)
./scripts/push.sh "feat: add contact search"

# 2. Deploy to server  (SSH into server)
bash ~/velocity-crm-src/scripts/deploy.sh staging
```

---

## Scenario 2 — Mike pushed UI updates to main

```bash
# 1. Merge Mike's changes into your branch  (Git Bash, Windows)
./scripts/sync-main.sh
#    → shows incoming commits, asks to confirm, merges, offers to push

# 2. Deploy to server  (SSH into server)
bash ~/velocity-crm-src/scripts/deploy.sh staging
```

---

## Scenario 3 — Both you and Mike have changes

```bash
# 1. Merge Mike's changes first  (Git Bash, Windows)
./scripts/sync-main.sh

# 2. Commit and push your changes
./scripts/push.sh "your message"

# 3. Deploy to server  (SSH into server)
bash ~/velocity-crm-src/scripts/deploy.sh staging
```

---

## What deploy.sh rebuilds (smart — only what changed)

| Changed path in git | Action on server |
|---------------------|-----------------|
| `dotnet-api/src/` | `dotnet publish` (self-contained) → restart `velocity-dotnet` |
| `crm/api/src/` | `npm run build` → restart `velocity-crm` (Fastify API) |
| `crm/react-app/src/` or `crm/react-app/public/` | `npm ci && npm run build` (Vite) → rsync `dist/` → `/var/www/velocity-crm` → nginx reload |
| `crm/db/migrations/` | Run new `.sql` files against the DB |

> **Note:** The React app's `dist/` folder is **never committed to git** — it is always built
> fresh on the server. Only `src/`, `public/`, and config files are committed.

Re-running deploy.sh is always safe — if nothing changed since last deploy it exits immediately.

---

## Environments

```bash
bash ~/velocity-crm-src/scripts/deploy.sh dev         # development
bash ~/velocity-crm-src/scripts/deploy.sh staging     # staging (default)
bash ~/velocity-crm-src/scripts/deploy.sh production  # production (main branch)
```

| Environment | Git branch pulled | DB | Use for |
|-------------|------------------|----|---------|
| `dev` | `jeya-dotnet-api` | `velocity_dev` | Local testing |
| `staging` | `jeya-dotnet-api` | `velocity` | Demo & QA (current server) |
| `production` | `main` | `velocity` | Live production server |

---

## Server services

```bash
# Check all at once
for svc in velocity-dotnet velocity-crm nginx postgresql redis; do
    echo "$svc: $(systemctl is-active $svc)"
done

# Health endpoints
curl http://localhost:5100/health   # .NET Auth API
curl http://localhost:3000/health   # CRM API (Node/Fastify)

# View logs
journalctl -u velocity-dotnet -n 50 --no-pager
journalctl -u velocity-crm    -n 50 --no-pager
sudo tail -50 /var/log/nginx/error.log
```

---

## nginx routing (velocity.gabriels.net)

```
/                    → /var/www/velocity-crm      (React SPA — index.html)
/api/auth/*          → .NET Auth API :5100
/api/events          → CRM API :3000/events       (SSE, long-lived, no buffering)
/api/*               → CRM API :3000              (/api prefix stripped)
```

The first React deploy automatically patches nginx to serve `index.html` instead
of the old `velocity_crm.html`. All client-side React Router routes (`/contacts`,
`/leads`, etc.) fall through to `index.html` via `try_files`.

---

## Key files on the server (not in git)

| File | Purpose |
|------|---------|
| `~/velocity-crm-src/dotnet-api/src/VelocityCRM.Api/appsettings.Production.json` | DB connection + JWT secret for .NET API |
| `/etc/systemd/system/velocity-crm.service` | CRM API service config + env vars (JWT_SECRET, DATABASE_URL, etc.) |
| `/etc/systemd/system/velocity-dotnet.service` | .NET API service config |
| `/etc/nginx/conf.d/velocity-domain.conf` | nginx virtual host config |
| `/opt/velocity-crm-dotnet/` | .NET self-contained binary |
| `~/dotnet/` | .NET 10 SDK (installed manually — Microsoft CDN blocked on this network) |

---

## Local development (React app)

```bash
# Start the React dev server (auto-proxies /api → localhost:3000)
cd crm/react-app
npm run dev
# → http://localhost:5173

# The CRM API must also be running:
cd crm/api
npm run dev
# → http://localhost:3000
```

---

## Troubleshooting

**velocity-crm fails to start (EADDRINUSE :3000)**
```bash
sudo fuser -k 3000/tcp && sudo systemctl start velocity-crm
```

**velocity-dotnet fails (status=203/EXEC — SELinux)**
```bash
sudo restorecon -Rv /opt/velocity-crm-dotnet/
sudo systemctl start velocity-dotnet
```

**nginx 502 Bad Gateway**
```bash
sudo setsebool -P httpd_can_network_connect on
```

**Site unreachable (port 80 blocked)**
```bash
sudo firewall-cmd --permanent --add-service=http && sudo firewall-cmd --reload
```

**Force redeploy everything (ignore last-deploy marker)**
```bash
rm /tmp/.velocity-last-deploy-staging
bash ~/velocity-crm-src/scripts/deploy.sh staging
```

**React app blank page / 404 on refresh**
```bash
# Confirm nginx try_files points to index.html (not velocity_crm.html)
grep -r "try_files" /etc/nginx/conf.d/ /etc/nginx/sites-enabled/
# Should show: try_files $uri $uri/ /index.html;
```
