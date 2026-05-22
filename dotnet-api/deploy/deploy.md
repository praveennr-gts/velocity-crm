# Velocity CRM — Deployment Guide

## Architecture

```
Your machine (Windows)
  └─ h:\CRM\Velocity\app\          ← local git working tree
        └─ scripts\push.sh          ← commit & push to GitHub

GitHub (jeya-dotnet-api branch)
  └─ git@github.com:Gabriels-Technology-Solutions/velocity-crm.git

Linux server (Rocky Linux 9)
  └─ ~/velocity-crm-src/            ← server git checkout
        └─ scripts/deploy.sh        ← pull & smart rebuild
```

**Running services on the server:**

| Service          | Port | What it does                          |
|------------------|------|---------------------------------------|
| `velocity-dotnet`| 5100 | .NET Auth API (JWT login)             |
| `velocity-crm`   | 3000 | TypeScript CRM API (Fastify)          |
| `nginx`          | 80   | Reverse proxy + serves static files   |
| `postgresql`     | 5432 | Postgres 16 database                  |
| `redis`          | 6379 | Session / cache                       |

**nginx routing:**

```
velocity.gabriels.net/          → /var/www/velocity-crm (static)
velocity.gabriels.net/api/auth/ → .NET Auth API :5100
velocity.gabriels.net/api/      → CRM API :3000
velocity.gabriels.net/api/events → CRM API :3000/events (SSE, unbuffered)
```

---

## Step 1 — One-Time Server Setup

Run this once after the server is provisioned. It installs git + .NET SDK,
clones the repo, and creates the production config file.

**Before running:**
1. Generate a GitHub personal access token (classic, `repo:read` scope) at
   `github.com → Settings → Developer settings → Personal access tokens`
2. Edit `scripts/server-setup.sh` — set `GITHUB_TOKEN="ghp_yourtoken"`

**Run on the server (SSH in first):**

```bash
scp h:/CRM/Velocity/app/scripts/server-setup.sh jeyam@<server-ip>:~/
ssh jeyam@<server-ip>
bash ~/server-setup.sh
```

What it does:
- Installs `git` and `dotnet-sdk-10.0` via `dnf`
- Clones repo branch `jeya-dotnet-api` into `~/velocity-crm-src/`
- Creates `dotnet-api/src/VelocityCRM.Api/appsettings.Production.json`
  (gitignored — holds the localhost Postgres connection string and JWT secret;
  never gets overwritten by future `git pull`)
- Makes `deploy.sh` executable

After setup, the deploy script will handle everything going forward.

---

## Step 2 — Build the .NET API (Self-Contained)

The server has **no system .NET runtime**. You must build a self-contained
publish from your Windows machine and upload it once (deploy.sh handles
subsequent rebuilds automatically once git + dotnet are installed on the server).

**First-time manual publish and upload:**

```powershell
# In Git Bash or WSL from the repo root:
cd dotnet-api

dotnet publish src/VelocityCRM.Api/VelocityCRM.Api.csproj `
    -c Release -r linux-x64 --self-contained true `
    -o publish-linux --nologo

# Upload to server via SFTP (publish-linux/ is gitignored — 109 MB):
scp -r publish-linux/* jeyam@<server-ip>:/tmp/dotnet-new/

# On the server:
sudo systemctl stop velocity-dotnet
sudo pkill -9 -f VelocityCRM.Api 2>/dev/null || true
sudo cp -a /tmp/dotnet-new/. /opt/velocity-crm-dotnet/
sudo chmod +x /opt/velocity-crm-dotnet/VelocityCRM.Api
sudo restorecon -Rv /opt/velocity-crm-dotnet/     # fix SELinux labels
sudo systemctl start velocity-dotnet
```

> **Why `restorecon`?** Files copied from `/tmp` carry the `user_tmp_t`
> SELinux type. systemd refuses to execute them (`status=203/EXEC`).
> `restorecon` relabels them to `usr_t`.

> **Why self-contained?** The server has no `dotnet` in PATH. Self-contained
> bundles the runtime (358 files, ~109 MB). Framework-dependent publishes
> (~30 files) will fail with "No frameworks were found".

Once `server-setup.sh` has installed the .NET SDK on the server, `deploy.sh`
handles rebuilds automatically — no more manual SFTP for .NET changes.

---

## Step 3 — Push Local Changes to GitHub

Use `push.sh` from Git Bash (Windows) or WSL. It stages only source files
(never build artifacts), prompts for a commit message, and pushes.

```bash
# From anywhere inside the repo:
./scripts/push.sh

# Or pass the message inline:
./scripts/push.sh "feat: add listings filter"
```

What it stages:
- All tracked modifications (`git add -u`)
- `crm/js/`, `crm/*.html`, `crm/*.png` (frontend)
- `crm/api/src/` (CRM TypeScript API)
- `dotnet-api/src/`, `dotnet-api/migrations/` (.NET API)
- `scripts/`, `.gitignore`

**Not staged (excluded by .gitignore):**
- `dotnet-api/publish-linux/` — self-contained build output
- `node_modules/`, `dist/` — npm artifacts
- `appsettings.Production.json` — server-only secrets file

---

## Step 4 — Merge Mike's UI Changes from `main`

Mike works on the `main` branch. Use `sync-main.sh` before starting a session
or before deploying if he has pushed new changes.

```bash
./scripts/sync-main.sh
```

What it does:
1. `git fetch origin`
2. Shows incoming commits from `origin/main` and the files they touch
3. Asks for confirmation before merging
4. Merges `origin/main` into the current branch (`jeya-dotnet-api`) with `--no-edit`
5. Shows the final diff and offers to push to GitHub

---

## Step 5 — Deploy to the Server

SSH into the server and run `deploy.sh`. It pulls the latest code and rebuilds
only the components that changed.

```bash
ssh jeyam@<server-ip>
~/velocity-crm-src/scripts/deploy.sh
```

**What it rebuilds (based on `git diff` since last deploy):**

| Changed path                  | Action                                             |
|-------------------------------|----------------------------------------------------|
| `dotnet-api/src/`             | `dotnet publish` (self-contained) + restart service|
| `crm/api/src/`                | `npm run build` + restart `velocity-crm`          |
| `crm/js/` or `crm/*.html`    | `rsync` to `/var/www/velocity-crm` + nginx reload  |
| `crm/db/migrations/`         | Run new `*.sql` files against the `velocity` DB    |

The last deployed commit is recorded in `/tmp/.velocity-last-deploy`.
Re-running the script is safe — if nothing changed it exits immediately.

**Health checks run at the end:**
- `curl http://localhost:5100/health` → Auth API
- `curl -H 'Host: velocity.gabriels.net' http://127.0.0.1/` → Frontend via nginx

---

## Environments

`deploy.sh` accepts an optional environment argument. Default is `staging`.

```bash
bash ~/velocity-crm-src/scripts/deploy.sh              # staging (default)
bash ~/velocity-crm-src/scripts/deploy.sh dev          # development
bash ~/velocity-crm-src/scripts/deploy.sh staging      # staging
bash ~/velocity-crm-src/scripts/deploy.sh production   # production
```

| Environment | Git branch | DB name | ASPNETCORE_ENV | Use for |
|-------------|-----------|---------|----------------|---------|
| `dev` | `jeya-dotnet-api` | `velocity_dev` | Development | Local testing on server |
| `staging` | `jeya-dotnet-api` | `velocity` | Staging | Current server — demo & QA |
| `production` | `main` | `velocity` | Production | Future production server |

Each environment tracks its last deployed commit separately in
`/tmp/.velocity-last-deploy-<env>`, so staging and production deploys on the
same server don't interfere with each other.

**Per-environment config (on each server, gitignored):**

- `.NET API` → `appsettings.<AspNetEnv>.json` (DB connection string, JWT secret)
- `CRM API` → env vars in `/etc/systemd/system/velocity-crm.service`
  (`DATABASE_URL`, `JWT_SECRET`, `NODE_ENV`, etc.)

---

## Typical Daily Workflow

```
1. (Optional) Sync Mike's changes first:
   ./scripts/sync-main.sh

2. Make your code changes locally.

3. Push to GitHub:
   ./scripts/push.sh "your commit message"

4. Deploy to server:
   ssh jeyam@<server-ip>
   ~/velocity-crm-src/scripts/deploy.sh
```

---

## deploy.ps1 — What It's For

`deploy.ps1` is a PowerShell script for deploying to a **Windows Server** or
as an alternative path for Linux when PowerShell Core (`pwsh`) is installed.
It supports `-Env local|dev|staging|production`, `-Migrate`, and `-SkipBuild`.

For the current setup (Rocky Linux 9 + Git Bash on Windows), use the shell
scripts (`push.sh`, `deploy.sh`) instead. `deploy.ps1` is kept for future use
if the team ever deploys from a Windows CI pipeline or to a Windows server.

Example usage (if ever needed):
```powershell
# Local development
.\deploy.ps1 -Env local -Migrate

# Staging — skip build (artifact already on server), run migrations
.\deploy.ps1 -Env staging -SkipBuild -Migrate -EnvFile .\staging.env

# Production — custom deploy path, no auto-migrate
.\deploy.ps1 -Env production -DeployPath /opt/velocity-crm -Port 5200
```

---

## Troubleshooting

### Service won't start: `status=203/EXEC`
SELinux blocked execution. Files from `/tmp` have the wrong context.
```bash
sudo restorecon -Rv /opt/velocity-crm-dotnet/
sudo systemctl start velocity-dotnet
```

### Service won't start: `No frameworks were found`
You deployed a framework-dependent build but the server has no system .NET.
Rebuild with `--self-contained true -r linux-x64` (see Step 2).

### "Text file busy" when overwriting the binary
An orphan process still has the old binary open.
```bash
sudo systemctl stop velocity-dotnet
sudo pkill -9 -f VelocityCRM.Api 2>/dev/null || true
# Now copy the new binary
```

### nginx returns 502 Bad Gateway
SELinux is blocking nginx from connecting to backend services.
```bash
sudo setsebool -P httpd_can_network_connect on
```

### velocity.gabriels.net unreachable (site can't be reached)
Port 80 is closed. Rocky Linux 9 uses firewalld (not iptables).
```bash
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --reload
```

### CRM API in wrong auth mode
Check the systemd unit env vars:
```bash
sudo systemctl cat velocity-crm
# Should show JWT_SECRET=<value> for jwt-symmetric mode
# or JWT_JWKS_URL for jwks mode
# or neither for dev-headers mode (X-Agent-Id header)
```
Edit `/etc/systemd/system/velocity-crm.service`, then:
```bash
sudo systemctl daemon-reload && sudo systemctl restart velocity-crm
```

### Check all service statuses at once
```bash
for svc in velocity-dotnet velocity-crm nginx postgresql redis; do
    echo "$svc: $(systemctl is-active $svc)"
done
```

### View recent logs
```bash
journalctl -u velocity-dotnet -n 50 --no-pager
journalctl -u velocity-crm    -n 50 --no-pager
sudo tail -50 /var/log/nginx/error.log
```
