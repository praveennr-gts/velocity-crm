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
#   dotnet-api/src/          → dotnet publish (self-contained) + restart velocity-dotnet
#   crm/api/src/             → npm run build + restart velocity-crm
#   crm/app/src|public       → npm run build (Vite) + rsync dist/ → /var/www/velocity-crm
#   crm/db/migrations/       → run new SQL migration files
#
# The last-deployed commit is recorded in /tmp/.velocity-last-deploy-<ENV>
# so re-running the script is safe and only applies new changes.

set -euo pipefail

ENV="${1:-staging}"

# ── Environment config ────────────────────────────────────────────────────────
case "$ENV" in
  dev)
    BRANCH="develop"
    DB_NAME="velocity_dev"
    ASPNETCORE_ENV="Development"
    CRM_SERVICE="velocity-crm"
    DOTNET_SERVICE="velocity-dotnet"
    ;;
  staging)
    BRANCH="develop"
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
REACT_APP_DIR="$SRC_DIR/crm/app"
NEXTJS_DIR="$SRC_DIR/velocity-nextjs"
NEXTJS_SERVICE="velocity-react"
MAILER_DIR="$SRC_DIR/Microservices/Mailer"
MAILER_SERVICE="velocity-mailer"
PASS="${SUDO_PASS:-}"
# Production appsettings stored outside the repo (gitignored); copied on each .NET deploy.
DOTNET_APPSETTINGS_SRC="/etc/velocity-crm-appsettings.Production.json"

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
REBUILD_REACT=false
REBUILD_NEXTJS=false
REBUILD_MAILER=false
RUN_MIGRATIONS=false
RUN_LISTINGS_MIGRATIONS=false

echo "$CHANGED" | grep -q "^dotnet-api/src/"       && REBUILD_DOTNET=true   || true
echo "$CHANGED" | grep -q "^crm/api/src/"           && REBUILD_CRM_API=true  || true
echo "$CHANGED" | grep -qE \
  "^crm/app/(src|public|index\.html|package\.json|vite\.config|tsconfig)" \
                                                     && REBUILD_REACT=true   || true
echo "$CHANGED" | grep -qE \
  "^Microservices/Mailer/(src|package\.json|tsconfig)" \
                                                     && REBUILD_MAILER=true  || true
echo "$CHANGED" | grep -q "^crm/db/migrations/"       && RUN_MIGRATIONS=true         || true
echo "$CHANGED" | grep -q "^listings/db/migrations/" && RUN_LISTINGS_MIGRATIONS=true  || true
echo "$CHANGED" | grep -q "^velocity-nextjs/"         && REBUILD_NEXTJS=true          || true

echo "  Rebuild .NET API       : $REBUILD_DOTNET"
echo "  Rebuild CRM API        : $REBUILD_CRM_API"
echo "  Rebuild React UI       : $REBUILD_REACT"
echo "  Rebuild Next.js app    : $REBUILD_NEXTJS"
echo "  Rebuild Mailer         : $REBUILD_MAILER"
echo "  Run CRM migrations     : $RUN_MIGRATIONS"
echo "  Run Listings migrations: $RUN_LISTINGS_MIGRATIONS"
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

    # Copy production appsettings from the server's canonical location (gitignored — not in repo).
    # Store the authoritative file at DOTNET_APPSETTINGS_SRC (/etc/velocity-crm-appsettings.Production.json).
    if [[ -f "$DOTNET_APPSETTINGS_SRC" ]]; then
        sudo_run "cp '$DOTNET_APPSETTINGS_SRC' '$DOTNET_DEPLOY/appsettings.Production.json'"
        echo "    Copied appsettings.Production.json from $DOTNET_APPSETTINGS_SRC"
    else
        echo "    WARNING: $DOTNET_APPSETTINGS_SRC not found — appsettings.Production.json not updated."
        echo "    Create it on the server with the Auth, FileStorage, Cors, and Stripe sections."
    fi

    echo ">>> Running .NET DB migrations ..."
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

# ── CRM API (TypeScript/Fastify) rebuild + restart ────────────────────────────
if $REBUILD_CRM_API; then
    echo ">>> Building CRM API TypeScript ..."
    cd "$API_DIR"
    npm install --silent 2>&1 | tail -3
    npm run build 2>&1 | tail -5

    echo ">>> Restarting $CRM_SERVICE ..."
    # Step 1: stop the systemd unit
    sudo_run "systemctl stop $CRM_SERVICE 2>/dev/null || true"
    sleep 2
    # Step 2: kill anything still holding port 3000 (catches stale node processes
    # not owned by systemd — the source of the EADDRINUSE crash-loop)
    sudo_run "fuser -k 3000/tcp 2>/dev/null || true"
    sleep 1
    # Step 3: start fresh
    sudo_run "systemctl start $CRM_SERVICE"
    sleep 5
    STATUS=$(sudo_run "systemctl is-active $CRM_SERVICE" 2>/dev/null || echo "failed")
    echo "    $CRM_SERVICE: $STATUS"
    cd "$SRC_DIR"
fi

# ── Mailer Microservice rebuild + restart ─────────────────────────────────────
if $REBUILD_MAILER; then
    echo ">>> Building Mailer Microservice (TypeScript) ..."
    cd "$MAILER_DIR"
    npm install --silent 2>&1 | tail -3
    npm run build 2>&1 | tail -5

    echo ">>> Running Mailer DB migrations ..."
    node dist/db/migrate.js 2>&1 | tail -5

    echo ">>> Restarting $MAILER_SERVICE ..."
    sudo_run "systemctl stop $MAILER_SERVICE 2>/dev/null || true"
    sleep 2
    sudo_run "fuser -k 3002/tcp 2>/dev/null || true"
    sleep 1
    sudo_run "systemctl start $MAILER_SERVICE"
    sleep 4
    STATUS=$(sudo_run "systemctl is-active $MAILER_SERVICE" 2>/dev/null || echo "failed")
    echo "    $MAILER_SERVICE: $STATUS"
    cd "$SRC_DIR"
fi

# ── React frontend build + deploy ─────────────────────────────────────────────
if $REBUILD_REACT; then
    echo ">>> Building React frontend (Vite) ..."
    cd "$REACT_APP_DIR"
    npm ci --silent 2>&1 | tail -5
    npm run build 2>&1 | tail -10

    echo ">>> Deploying React build to $WEB_ROOT ..."
    # --delete removes old vanilla-app files (velocity_crm.html etc.) on first run
    sudo_run "rsync -a --checksum --delete \
        --exclude='.gitkeep' \
        '$REACT_APP_DIR/dist/' '$WEB_ROOT/'"

    # Switch nginx to serve the React SPA (index.html, not velocity_crm.html).
    # These sed commands are idempotent — safe to run on every React deploy.
    for NGINX_CONF in /etc/nginx/conf.d/*.conf /etc/nginx/sites-enabled/default; do
        [[ -f "$NGINX_CONF" ]] || continue
        sudo_run "sed -i \
            -e 's|index velocity_crm\.html[^;]*;|index index.html;|g' \
            -e 's|try_files \\\$uri \\\$uri/ /velocity_crm\.html;|try_files \\\$uri \\\$uri/ /index.html;|g' \
            '$NGINX_CONF'"
    done

    echo ">>> Reloading nginx ..."
    sudo_run "systemctl reload nginx"
    cd "$SRC_DIR"
fi

# ── Next.js new CRM app build + restart ──────────────────────────────────────
if $REBUILD_NEXTJS; then
    echo ">>> Installing Next.js dependencies ..."
    cd "$NEXTJS_DIR"
    yarn install --frozen-lockfile 2>&1 | tail -5

    echo ">>> Building Next.js app ..."
    yarn build 2>&1 | tail -10

    echo ">>> Restarting $NEXTJS_SERVICE ..."
    sudo_run "systemctl stop $NEXTJS_SERVICE 2>/dev/null || true"
    sleep 2
    sudo_run "fuser -k 4000/tcp 2>/dev/null || true"
    sleep 1
    sudo_run "systemctl start $NEXTJS_SERVICE"
    sleep 5
    STATUS=$(sudo_run "systemctl is-active $NEXTJS_SERVICE" 2>/dev/null || echo "failed")
    echo "    $NEXTJS_SERVICE: $STATUS"
    cd "$SRC_DIR"
fi

# ── DB migrations (CRM schema) ────────────────────────────────────────────────
if $RUN_MIGRATIONS; then
    echo ">>> Running new CRM DB migrations ..."
    for f in "$SRC_DIR/crm/db/migrations/"*.sql; do
        echo "    Applying $(basename $f) ..."
        PGPASSWORD=postgres psql -U postgres -d "$DB_NAME" -f "$f" 2>&1 | tail -3
    done
fi

# ── DB migrations (Listings schema) ──────────────────────────────────────────
if $RUN_LISTINGS_MIGRATIONS; then
    echo ">>> Running new Listings DB migrations ..."
    for f in "$SRC_DIR/listings/db/migrations/"*.sql; do
        echo "    Applying $(basename $f) ..."
        PGPASSWORD=postgres psql -U postgres -d "velocity_listings" -f "$f" 2>&1 | tail -3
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
curl -s http://localhost:3002/health --max-time 5 | grep -o '"status":"[^"]*"' \
    && echo "  Mailer    :3002 OK" || echo "  Mailer    :3002 FAILED"
curl -s http://localhost:4000/ --max-time 5 -o /dev/null -w "  Next.js   :4000 HTTP %{http_code}\n" || true
curl -s -o /dev/null -w "  Frontend  :80   HTTP %{http_code}\n" \
    -H 'Host: velocity.gabriels.net' http://127.0.0.1/ --max-time 5

echo ""
echo "================================================================"
echo "  Deploy [$ENV] complete — $CURR_COMMIT"
echo "  http://velocity.gabriels.net"
echo "================================================================"
