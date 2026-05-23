#!/usr/bin/env bash
# deploy.sh — Pull latest code and rebuild only what changed.
# Run ON the Linux server after pushing from your local machine.
#
# Usage (SSH into server first):
#   ~/velocity-crm-src/scripts/deploy.sh [ENV]
#
#   ENV = dev | staging | production   (default: staging)
#
# What it rebuilds, based on git diff since last deploy:
#
#   dotnet-api/src/      → dotnet publish (self-contained) + restart velocity-dotnet
#   crm/api/src/         → npm run build + restart velocity-crm
#   crm/js/ or crm/*.html → rsync static files to /var/www/velocity-crm + nginx reload
#   crm/db/migrations/   → run new SQL migration files
#
# The last-deployed commit is recorded in /tmp/.velocity-last-deploy-<ENV>
# so re-running the script is safe and only applies new changes.

set -euo pipefail

ENV="${1:-staging}"

# ── Environment config ────────────────────────────────────────────────────────
case "$ENV" in
  dev)
    BRANCH="jeya-dotnet-api"
    DB_NAME="velocity_dev"
    ASPNETCORE_ENV="Development"
    CRM_SERVICE="velocity-crm"
    DOTNET_SERVICE="velocity-dotnet"
    ;;
  staging)
    BRANCH="jeya-dotnet-api"
    DB_NAME="velocity"
    ASPNETCORE_ENV="Staging"
    CRM_SERVICE="velocity-crm"
    DOTNET_SERVICE="velocity-dotnet"
    ;;
  production)
    BRANCH="main"
    DB_NAME="velocity"
    ASPNETCORE_ENV="Production"
    CRM_SERVICE="velocity-crm"
    DOTNET_SERVICE="velocity-dotnet"
    ;;
  *)
    echo "Unknown environment: $ENV. Use: dev | staging | production"
    exit 1
    ;;
esac

LAST_DEPLOY_FILE="/tmp/.velocity-last-deploy-${ENV}"

SRC_DIR="$HOME/velocity-crm-src"
WEB_ROOT="/var/www/velocity-crm"
DOTNET_DEPLOY="/opt/velocity-crm-dotnet"
API_DIR="$SRC_DIR/crm/api"
PASS="${SUDO_PASS:-}"

sudo_run() { echo "$PASS" | sudo -S bash -c "$1"; }

echo ""
echo "================================================================"
echo "  Velocity CRM Deploy [$ENV] — $(date '+%Y-%m-%d %H:%M:%S')"
echo "================================================================"

# ── Pull latest ───────────────────────────────────────────────────────────────
cd "$SRC_DIR"

echo ""
echo ">>> git pull origin $BRANCH"
git pull --ff-only origin "$BRANCH"

PREV_COMMIT=$(cat "$LAST_DEPLOY_FILE" 2>/dev/null || git rev-parse HEAD~1 2>/dev/null || echo "")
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

    echo ">>> Stopping $DOTNET_SERVICE ..."
    sudo_run "systemctl stop $DOTNET_SERVICE"
    pkill -9 -f VelocityCRM.Api 2>/dev/null || true
    sleep 1

    echo ">>> Deploying to $DOTNET_DEPLOY ..."
    sudo_run "cp -a /tmp/dotnet-publish-new/. $DOTNET_DEPLOY/ && chmod +x $DOTNET_DEPLOY/VelocityCRM.Api"
    sudo_run "restorecon -Rv $DOTNET_DEPLOY/ 2>&1 | tail -1"
    rm -rf /tmp/dotnet-publish-new

    echo ">>> Running .NET DB migrations ..."
    # Read the environment from the service env file so migrations use the same
    # DB config as the running service (typically appsettings.Production.json).
    SVCENV=$(grep '^ASPNETCORE_ENVIRONMENT=' /etc/velocity-dotnet.env 2>/dev/null \
              | cut -d= -f2 || echo "Production")
    ASPNETCORE_ENVIRONMENT="$SVCENV" \
    $DOTNET_DEPLOY/VelocityCRM.Api --migrate-only \
        2>&1 | grep -E "Running|Done|migration|Error|Exception" || true

    echo ">>> Starting $DOTNET_SERVICE ..."
    sudo_run "systemctl start $DOTNET_SERVICE"
    sleep 4
    STATUS=$(sudo_run "systemctl is-active $DOTNET_SERVICE" 2>/dev/null || echo "failed")
    echo "    $DOTNET_SERVICE: $STATUS"
fi

# ── CRM API (TypeScript) rebuild + restart ────────────────────────────────────
if $REBUILD_CRM_API; then
    echo ">>> Building CRM API TypeScript ..."
    cd "$API_DIR"
    npm install --silent 2>&1 | tail -3
    npm run build 2>&1 | tail -5

    echo ">>> Restarting $CRM_SERVICE ..."
    sudo_run "systemctl stop $CRM_SERVICE; sleep 1; fuser -k 3000/tcp 2>/dev/null || true; sleep 1; systemctl start $CRM_SERVICE"
    sleep 4
    STATUS=$(sudo_run "systemctl is-active $CRM_SERVICE" 2>/dev/null || echo "failed")
    echo "    $CRM_SERVICE: $STATUS"
    cd "$SRC_DIR"
fi

# ── Sync frontend static files ────────────────────────────────────────────────
if $SYNC_FRONTEND; then
    echo ">>> Syncing frontend to $WEB_ROOT ..."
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
    for f in "$SRC_DIR/crm/db/migrations/"*.sql; do
        echo "    Applying $(basename $f) ..."
        PGPASSWORD=postgres psql -U postgres -d "$DB_NAME" -f "$f" 2>&1 | tail -3
    done
fi

# ── Record successful deploy ──────────────────────────────────────────────────
echo "$CURR_COMMIT" > "$LAST_DEPLOY_FILE"

# ── Health checks ─────────────────────────────────────────────────────────────
echo ""
echo "=== Health checks ==="
curl -s http://localhost:5100/health --max-time 5 | grep -o '"status":"[^"]*"' \
    && echo "  Auth API  :5100 OK" || echo "  Auth API  :5100 FAILED"
curl -s http://localhost:3000/health --max-time 5 | grep -o '"status":"[^"]*"' \
    && echo "  CRM API   :3000 OK" || echo "  CRM API   :3000 FAILED"
curl -s -o /dev/null -w "  Frontend  :80   HTTP %{http_code}\n" \
    -H 'Host: velocity.gabriels.net' http://127.0.0.1/ --max-time 5

echo ""
echo "================================================================"
echo "  Deploy [$ENV] complete — $CURR_COMMIT"
echo "  http://velocity.gabriels.net"
echo "================================================================"
