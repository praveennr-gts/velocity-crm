#!/usr/bin/env bash
# push.sh — commit all tracked changes and push to jeya-dotnet-api.
# Run from anywhere inside the repo (Git Bash on Windows, or WSL).
#
# Usage:
#   ./scripts/push.sh
#   ./scripts/push.sh "feat: add listings filter"   # optional inline message

set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

BRANCH=$(git rev-parse --abbrev-ref HEAD)
if [[ "$BRANCH" != "jeya-dotnet-api" ]]; then
    echo "WARNING: you are on branch '$BRANCH', not jeya-dotnet-api."
    read -rp "Continue anyway? [y/N] " CONT
    [[ "${CONT,,}" != "y" ]] && exit 0
fi

echo ""
echo "=== Changed files ==="
git status --short
echo ""

# Nothing to commit?
if git diff --quiet && git diff --cached --quiet; then
    echo "Nothing to commit. Working tree is clean."
    exit 0
fi

# Commit message — either passed as argument or prompted
if [[ $# -ge 1 && -n "$1" ]]; then
    MSG="$1"
else
    read -rp "Commit message (leave blank to abort): " MSG
    [[ -z "$MSG" ]] && { echo "Aborted."; exit 0; }
fi

# Stage all tracked modifications
git add -u

# ── React frontend (source only — dist/ is gitignored and built on the server)
git add crm/react-app/src/ 2>/dev/null || true
git add crm/react-app/public/ 2>/dev/null || true
git add crm/react-app/index.html 2>/dev/null || true
git add crm/react-app/package.json crm/react-app/package-lock.json 2>/dev/null || true
git add crm/react-app/vite.config.ts crm/react-app/tailwind.config.js \
        crm/react-app/postcss.config.js crm/react-app/tsconfig*.json 2>/dev/null || true

# ── CRM Node API
git add crm/api/src/ 2>/dev/null || true

# ── .NET API
git add dotnet-api/src/ dotnet-api/migrations/ 2>/dev/null || true

# ── Scripts + config (this file, deploy.sh, workflow.md, etc.)
git add scripts/ 2>/dev/null || true
git add .gitignore 2>/dev/null || true

# ── Vanilla HTML app (kept for reference; nginx now serves the React build)
git add crm/js/ crm/*.html crm/*.png crm/*.css 2>/dev/null || true

echo ""
echo "=== Staged ==="
git diff --cached --name-only

git commit -m "$MSG"
git push origin "$BRANCH"

echo ""
echo "Done. Pushed to origin/$BRANCH"
echo "Next: SSH to the server and run  ~/velocity-crm-src/scripts/deploy.sh staging"
