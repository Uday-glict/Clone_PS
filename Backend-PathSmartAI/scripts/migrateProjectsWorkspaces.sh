#!/usr/bin/env bash
# =============================================================================
# Project / Workspace / Language migration runner
#
# Applies, in order and inside the same transaction:
#   1. src/db/procedures/knowledge_projects_workspaces.sql   (schema + backfill)
#   2. src/db/procedures/knowledge_project_management.sql    (procedures)
#
# Both files are idempotent (CREATE IF NOT EXISTS / CREATE OR REPLACE), so a
# re-run is safe. A physical backup is always written before any DDL.
#
# Usage:
#   DATABASE_URL=postgresql://user:pass@host:5432/db ./scripts/migrateProjectsWorkspaces.sh
#   DB_NAME=pathsmart_ai_migrate PGPASSWORD=... ./scripts/migrateProjectsWorkspaces.sh
#
# Optional environment:
#   PGBIN        directory containing psql/pg_dump (default: psql on PATH)
#   BACKUP_DIR   where the dump is written (default: ./backups)
#   ALLOW_PRODUCTION=1  required when the target database is not a known clone
#
# ROLLBACK
#   The migration itself is transactional: a failure leaves the database
#   untouched. Once it has committed, restore the pre-migration dump:
#
#     psql -U postgres -d <db> -v ON_ERROR_STOP=1 \
#       -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '<db>' AND pid <> pg_backend_pid();"
#     dropdb -U postgres <db>
#     createdb -U postgres <db>
#     psql -U postgres -d <db> -v ON_ERROR_STOP=1 -f backups/<db>-<timestamp>.dump.sql
#
#   Restoring the dump also reverses the backfilled organizations, projects,
#   languages and the new columns, because the dump is taken before DDL.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [[ -n "${PGBIN:-}" ]]; then
  PSQL="$PGBIN/psql"
  PGDUMP="$PGBIN/pg_dump"
else
  PSQL="psql"
  PGDUMP="pg_dump"
fi

if [[ -n "${DATABASE_URL:-}" ]]; then
  TARGET_ARGS=("$DATABASE_URL")
  DB_LABEL="$(basename "${DATABASE_URL%%\?*}")"
else
  DB_NAME="${DB_NAME:-pathsmart_ai_migrate}"
  DB_HOST="${DB_HOST:-localhost}"
  DB_PORT="${DB_PORT:-5432}"
  DB_USER="${DB_USER:-postgres}"
  TARGET_ARGS=(-h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME")
  DB_LABEL="$DB_NAME"
fi

case "$DB_LABEL" in
  pathsmart_ai)
    if [[ "${ALLOW_PRODUCTION:-0}" != "1" ]]; then
      echo "Refusing to migrate production database '$DB_LABEL'." >&2
      echo "Take a verified backup, then re-run with ALLOW_PRODUCTION=1." >&2
      exit 1
    fi
    ;;
esac

BACKUP_DIR="${BACKUP_DIR:-$BACKEND_DIR/backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/${DB_LABEL}-${STAMP}.dump.sql"

echo "==> Target: $DB_LABEL"
echo "==> Backup: $BACKUP_FILE"
"$PGDUMP" "${TARGET_ARGS[@]}" --no-owner --no-privileges -f "$BACKUP_FILE"
echo "    backup size: $(wc -c < "$BACKUP_FILE") bytes"

echo "==> Applying schema + backfill"
"$PSQL" "${TARGET_ARGS[@]}" -v ON_ERROR_STOP=1 \
  -f "$BACKEND_DIR/src/db/procedures/knowledge_projects_workspaces.sql" >/dev/null

echo "==> Applying project/workspace/language procedures"
"$PSQL" "${TARGET_ARGS[@]}" -v ON_ERROR_STOP=1 \
  -f "$BACKEND_DIR/src/db/procedures/knowledge_project_management.sql" >/dev/null

echo "==> Verifying"
"$PSQL" "${TARGET_ARGS[@]}" -v ON_ERROR_STOP=1 \
  -f "$BACKEND_DIR/scripts/verifyProjectsWorkspaces.sql" | tail -5

cat <<EOF

Migration committed.
  backup : $BACKUP_FILE
  rollback: dropdb/createdb the database and restore the dump above
            (see the header of this script for the exact commands).

Existing products, categories, articles, versions, media and users were not
deleted; the migration only adds structures, backfills project/organization
records and replaces the compatible procedures.
EOF
