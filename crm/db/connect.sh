#!/usr/bin/env bash
# Velocity CRM — psql connection helper.
#
# Usage:
#   ./db/connect.sh                       # opens an interactive psql shell
#   ./db/connect.sh -c "SELECT 1"         # runs a one-off SQL command
#   ./db/connect.sh -f db/migrations/0001_init.sql   # applies a migration
#
# Reads DATABASE_URL from db/.env (one line: DATABASE_URL=postgres://...).
# Falls back to a local Docker default for quick spin-up.

set -euo pipefail
ENV_FILE="$(dirname "$0")/.env"
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  set -a; . "$ENV_FILE"; set +a
fi
: "${DATABASE_URL:=postgres://postgres:postgres@localhost:5432/velocity}"

if ! command -v psql >/dev/null 2>&1; then
  echo "psql not found. Install with: winget install -e --id PostgreSQL.PostgreSQL.16" >&2
  exit 127
fi

exec psql "$DATABASE_URL" "$@"
