#!/usr/bin/env bash
# server-setup.sh — ONE-TIME setup on the Rocky Linux 9 server.
# Run this ONCE via SSH after first deployment, then use deploy.sh going forward.
#
# What it does:
#   1. Installs git and dotnet-sdk-10
#   2. Clones the GitHub repo into ~/velocity-crm-src
#   3. Links the deployed app directory to the repo's source
#   4. Creates appsettings.Production.json (keeps the localhost connection string
#      outside of git, safe from future git pulls overwriting it)
#
# Usage (SSH into server first):
#   bash ~/server-setup.sh
#
# Before running: set GITHUB_TOKEN below (a classic PAT with repo read access)
# OR set up an SSH deploy key on GitHub and switch the clone URL to SSH.

set -euo pipefail

GITHUB_TOKEN=""          # personal access token with repo:read  (HTTPS clone)
GITHUB_REPO="Gabriels-Technology-Solutions/velocity-crm"
BRANCH="jeya-dotnet-api"

DB_PASS="postgres"
JWT_SECRET="dev-only-secret-change-before-production-deploy"
DEPLOY_DIR="/opt/velocity-crm-dotnet"  # where the .NET binary lives (managed separately)
SRC_DIR="$HOME/velocity-crm-src"       # git checkout lives here
SUDO_PASS="${SUDO_PASS:-}"             # set via env: SUDO_PASS=xxx bash server-setup.sh

sudo_run() { echo "$SUDO_PASS" | sudo -S bash -c "$1"; }

# ── 1. Install git ────────────────────────────────────────────────────────────
if ! command -v git &>/dev/null; then
    echo ">>> Installing git..."
    sudo_run "dnf install -y git"
fi
echo "git: $(git --version)"

# ── 2. Install .NET SDK 10 ────────────────────────────────────────────────────
if ! command -v dotnet &>/dev/null; then
    echo ">>> Installing .NET SDK 10..."
    sudo_run "rpm --import https://packages.microsoft.com/keys/microsoft.asc"
    sudo_run "curl -o /etc/yum.repos.d/microsoft-prod.repo https://packages.microsoft.com/config/rhel/9/prod.repo"
    sudo_run "dnf install -y dotnet-sdk-10.0"
fi
echo "dotnet: $(dotnet --version)"

# ── 3. Clone the repo ─────────────────────────────────────────────────────────
if [[ -d "$SRC_DIR/.git" ]]; then
    echo ">>> Repo already cloned at $SRC_DIR — skipping clone."
else
    echo ">>> Cloning $GITHUB_REPO ($BRANCH)..."
    if [[ -n "$GITHUB_TOKEN" ]]; then
        CLONE_URL="https://${GITHUB_TOKEN}@github.com/${GITHUB_REPO}.git"
    else
        # SSH — requires a deploy key added to the GitHub repo
        CLONE_URL="git@github.com:${GITHUB_REPO}.git"
    fi
    git clone --branch "$BRANCH" --single-branch "$CLONE_URL" "$SRC_DIR"
fi

# Store credentials so future pulls don't prompt (HTTPS only)
if [[ -n "$GITHUB_TOKEN" ]]; then
    git -C "$SRC_DIR" config credential.helper store
    echo "https://x-token:${GITHUB_TOKEN}@github.com" > ~/.git-credentials
    chmod 600 ~/.git-credentials
fi

# ── 4. Protect appsettings.json from future git pulls ────────────────────────
# The repo's appsettings.json may have AWS/RDS connection strings.
# Override with a Production file that git will never touch (it's in .gitignore).
PROD_SETTINGS="$SRC_DIR/dotnet-api/src/VelocityCRM.Api/appsettings.Production.json"
if [[ ! -f "$PROD_SETTINGS" ]]; then
    echo ">>> Creating appsettings.Production.json (gitignored, localhost override)..."
    cat > "$PROD_SETTINGS" <<EOF
{
  "ConnectionStrings": {
    "Velocity": "Host=localhost;Port=5432;Database=velocity;Username=postgres;Password=${DB_PASS}"
  },
  "Jwt": {
    "Secret": "${JWT_SECRET}",
    "Issuer": "velocity-crm",
    "Audience": "velocity-crm"
  }
}
EOF
fi

# ── 5. Create velocity_listings DB + run listings migrations ─────────────────
echo ">>> Setting up velocity_listings database ..."
PGPASSWORD="${DB_PASS}" psql -U postgres -c "CREATE DATABASE velocity_listings;" 2>/dev/null || true
for f in "$SRC_DIR/listings/db/migrations/"*.sql; do
    echo "    Applying $(basename $f) ..."
    PGPASSWORD="${DB_PASS}" psql -U postgres -d velocity_listings -f "$f" 2>&1 | tail -3
done

# ── 6. Add LISTINGS_DATABASE_URL to CRM service if not already present ────────
CRM_SERVICE_FILE="/etc/systemd/system/velocity-crm.service"
if [[ -f "$CRM_SERVICE_FILE" ]]; then
    if ! grep -q "LISTINGS_DATABASE_URL" "$CRM_SERVICE_FILE"; then
        echo ">>> Adding LISTINGS_DATABASE_URL to velocity-crm service ..."
        sudo_run "sed -i '/Environment=JWT_AUDIENCE/a Environment=LISTINGS_DATABASE_URL=postgresql://listings_reader:readonly@localhost:5432/velocity_listings' $CRM_SERVICE_FILE"
        sudo_run "systemctl daemon-reload"
        sudo_run "systemctl restart velocity-crm"
    fi
fi

# ── 7. Make deploy.sh executable ─────────────────────────────────────────────
chmod +x "$SRC_DIR/scripts/deploy.sh"

echo ""
echo "================================================================"
echo "  Server setup complete!"
echo "  Repo cloned to: $SRC_DIR"
echo "  Branch: $BRANCH"
echo ""
echo "  To deploy: $SRC_DIR/scripts/deploy.sh"
echo "================================================================"
