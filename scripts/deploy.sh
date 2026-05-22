#!/usr/bin/env bash
# deploy.sh — Pull latest code and rebuild only what changed.
# Run ON the Linux server after pushing from your local machine.
#
# Usage (SSH into server first):
#   ~/velocity-crm-src/scripts/deploy.sh
#
# What it rebuilds, based on git diff since last deploy:
#
#   dotnet-api/src/      → dotnet publish (self-contained) + restart velocity-dotnet
#   crm/api/src/         → npm run build + restart velocity-crm
#   crm/js/ or crm/*.html → rsync static files to /var/www/velocity-crm + nginx reload
#   crm/db/migrations/   → run new SQL migration files
#
# The last-deployed commit is recorded in /tmp/.velocity-last-deploy
# so re-running the script is safe and only applies new changes.

set -euo pipefail

SRC_DIR="$HOME/velocity-crm-src"
WEB_ROOT="/var/www/velocity-crm"
DOTNET_DEPLOY="/opt/velocity-crm-dotnet"
API_DIR="$SRC_DIR/crm/api"
PASS="Jey@m@2026"   # sudo password — move to a secrets file in production

sudo_run() { echo "$PASS" | sudo -S bash -c "$1"; }

echo ""
echo "================================================================"
echo "  Velocity CRM Deploy — $(date '+%Y-%m-%d %H:%M:%S')"
echo "================================================================"

# ── Pull latest ───────────────────────────────────────────────────────────────
cd "$SRC_DIR"

echo ""
echo ">>> git pull origin $(git rev-parse --abbrev-ref HEAD)"
git pull --ff-only

PREV_COMMIT=$(cat /tmp/.velocity-last-deploy 2>/dev/null || git rev-parse HEAD~1 2>/dev/null || echo "")
CURR_COMMIT=$(git rev-parse HEAD)

if [[ "$PREV_COMMIT" == "$CURR_COMMIT" ]]; then
    echo "  Already at $CURR_COMMIT — nothing new to deploy."
    exit 0
fi

# Compute changed paths between last deploy and now
if [[ -n "$PREV_COMMIT" ]]; then
    CHANGED=$(git diff --name-only "$PREV_COMMIT" "$CURR_COMMIT")
else
    CHANGED=$(git show --name-only --format="" HEAD)
fi

echo ""
echo "Changed files since last deploy ($PREV_COMMIT → $CURR_COMMIT):"
echo "$CHANGED" | sed 's/^/  /'
echo ""

# ── Determine which components need rebuilding ────────────────────────────────
REBUILD_DOTNET=false
REBUILD_CRM_API=false
SYNC_FRONTEND=false
RUN_MIGRATIONS=false

echo "$CHANGED" | grep -q "^dotnet-api/src/"       && REBUILD_DOTNET=true    || true
echo "$CHANGED" | grep -q "^crm/api/src/"           && REBUILD_CRM_API=true  || true
echo "$CHANGED" | grep -qE "^crm/(js/|[^/]+\.html|[^/]+\.png|[^/]+\.css)" \
                                                     && SYNC_FRONTEND=true    || true
echo "$CHANGED" | grep -q "^crm/db/migrations/"    && RUN_MIGRATIONS=true   || true
# Frontend JS change also needs nginx reload (sub_filter cache)
$SYNC_FRONTEND && RELOAD_NGINX=true || RELOAD_NGINX=false

echo "  Rebuild .NET API  : $REBUILD_DOTNET"
echo "  Rebuild CRM API   : $REBUILD_CRM_API"
echo "  Sync frontend     : $SYNC_FRONTEND"
echo "  Run DB migrations : $RUN_MIGRATIONS"
echo ""

# ── .NET Auth API rebuild + deploy ────────────────────────────────────────────
if $REBUILD_DOTNET; then
    echo ">>> Building .NET API (self-contained, linux-x64) ..."
    dotnet publish "$SRC_DIR/dotnet-api/src/VelocityCRM.Api/VelocityCRM.Api.csproj" \
        -c Release -r linux-x64 --self-contained true \
        -o /tmp/dotnet-publish-new \
        --nologo 2>&1 | tail -5

    echo ">>> Stopping velocity-dotnet ..."
    sudo_run "systemctl stop velocity-dotnet"
    # Kill any lingering orphan
    pkill -9 -f VelocityCRM.Api 2>/dev/null || true
    sleep 1

    echo ">>> Deploying to $DOTNET_DEPLOY ..."
    sudo_run "cp -a /tmp/dotnet-publish-new/. $DOTNET_DEPLOY/ && chmod +x $DOTNET_DEPLOY/VelocityCRM.Api"
    sudo_run "restorecon -Rv $DOTNET_DEPLOY/ 2>&1 | tail -1"
    rm -rf /tmp/dotnet-publish-new

    echo ">>> Starting velocity-dotnet ..."
    sudo_run "systemctl start velocity-dotnet"
    sleep 4
    STATUS=$(sudo_run "systemctl is-active velocity-dotnet" 2>/dev/null || echo "failed")
    echo "    velocity-dotnet: $STATUS"
fi

# ── CRM API (TypeScript) rebuild + restart ────────────────────────────────────
if $REBUILD_CRM_API; then
    echo ">>> Building CRM API TypeScript ..."
    cd "$API_DIR"
    npm install --silent 2>&1 | tail -3
    npm run build 2>&1 | tail -5

    echo ">>> Restarting velocity-crm ..."
    sudo_run "systemctl stop velocity-crm; sleep 1; fuser -k 3000/tcp 2>/dev/null || true; sleep 1; systemctl start velocity-crm"
    sleep 4
    STATUS=$(sudo_run "systemctl is-active velocity-crm" 2>/dev/null || echo "failed")
    echo "    velocity-crm: $STATUS"
    cd "$SRC_DIR"
fi

# ── Sync frontend static files ────────────────────────────────────────────────
if $SYNC_FRONTEND; then
    echo ">>> Syncing frontend to $WEB_ROOT ..."
    # Copy only the public-facing files; exclude server-side stuff
    sudo_run "rsync -av --checksum \
        --exclude='api/' \
        --exclude='db/' \
        --exclude='render/' \
        --exclude='node_modules/' \
        --exclude='*.md' \
        '$SRC_DIR/crm/' '$WEB_ROOT/'"

    if $RELOAD_NGINX; then
        echo ">>> Reloading nginx ..."
        sudo_run "systemctl reload nginx"
    fi
fi

# ── DB migrations (CRM schema) ────────────────────────────────────────────────
if $RUN_MIGRATIONS; then
    echo ">>> Running new CRM DB migrations ..."
    # Find SQL files not yet tracked (simple approach: try all, psql ignores already-run ones
    # if the migration runner is idempotent; otherwise track applied migrations)
    for f in "$SRC_DIR/crm/db/migrations/"*.sql; do
        echo "    Applying $(basename $f) ..."
        PGPASSWORD=postgres psql -U postgres -d velocity -f "$f" 2>&1 | tail -3
    done
fi

# ── Record successful deploy ──────────────────────────────────────────────────
echo "$CURR_COMMIT" > /tmp/.velocity-last-deploy

# ── Health checks ─────────────────────────────────────────────────────────────
echo ""
echo "=== Health checks ==="
curl -s http://localhost:5100/health --max-time 5 | grep -o '"status":"[^"]*"' \
    && echo "  Auth API  :5100 OK" || echo "  Auth API  :5100 FAILED"
curl -s -o /dev/null -w "  Frontend  :80   HTTP %{http_code}\n" \
    -H 'Host: velocity.gabriels.net' http://127.0.0.1/ --max-time 5

echo ""
echo "================================================================"
echo "  Deploy complete — $CURR_COMMIT"
echo "  http://velocity.gabriels.net"
echo "================================================================"
