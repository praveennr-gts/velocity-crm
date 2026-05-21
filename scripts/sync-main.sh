#!/usr/bin/env bash
# sync-main.sh — merge Mike's latest UI changes from origin/main
#                into the current branch (jeya-dotnet-api).
#
# Run locally in Git Bash / WSL before starting a session or before deploying
# if you know Mike has pushed new changes to main.
#
# Usage:  ./scripts/sync-main.sh

set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

BRANCH=$(git rev-parse --abbrev-ref HEAD)

echo "=== Fetching origin ==="
git fetch origin

# Show what's incoming from main
INCOMING=$(git log --oneline HEAD..origin/main 2>/dev/null || true)
if [[ -z "$INCOMING" ]]; then
    echo ""
    echo "origin/main has nothing new for $BRANCH. Already up to date."
    exit 0
fi

echo ""
echo "Commits coming in from origin/main:"
echo "$INCOMING"
echo ""

# Show which files will change
echo "Files changed in those commits:"
git diff --name-only HEAD origin/main | sort
echo ""

read -rp "Merge origin/main into $BRANCH? [y/N] " CONFIRM
[[ "${CONFIRM,,}" != "y" ]] && { echo "Aborted."; exit 0; }

git merge origin/main --no-edit

echo ""
echo "Merge complete on local branch $BRANCH."
echo ""
echo "=== Files changed vs before merge ==="
git diff --name-only ORIG_HEAD HEAD | sort
echo ""

read -rp "Push $BRANCH to GitHub now? [y/N] " PUSH
if [[ "${PUSH,,}" == "y" ]]; then
    git push origin "$BRANCH"
    echo ""
    echo "Done. origin/$BRANCH is up to date."
    echo "Next: SSH to server and run  ~/velocity-crm/scripts/deploy.sh"
fi
