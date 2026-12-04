#!/usr/bin/env bash
# H-85: creates (if missing) and migrates the isolated lab database. Development and CI only.
#   LAB_DATABASE_URL=postgres://app_runtime:app_runtime@127.0.0.1:5432/app_eval scripts/lab-db.sh
# Needs MIGRATION_DATABASE_URL (the owner role, which may create databases) and psql.
set -euo pipefail

: "${LAB_DATABASE_URL:?set LAB_DATABASE_URL (database name ending in _eval)}"
: "${MIGRATION_DATABASE_URL:?set MIGRATION_DATABASE_URL}"
NAME=${LAB_DATABASE_URL##*/}
NAME=${NAME%%\?*}
case "$NAME" in
  *_eval) ;;
  *) echo "refusing: database \"$NAME\" is not a lab database (name must end in _eval)" >&2; exit 1 ;;
esac
LAB_MIGRATION_URL="${MIGRATION_DATABASE_URL%/*}/$NAME"

if ! psql "$MIGRATION_DATABASE_URL" -tAc "select 1 from pg_database where datname = '$NAME'" | grep -q 1; then
  psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -c "create database \"$NAME\""
fi
# Same grants as docker/postgres/init.sql, which only ran for the first database.
psql "$LAB_MIGRATION_URL" -v ON_ERROR_STOP=1 <<'SQL'
grant usage on schema public to app_runtime;
alter default privileges for role app_migrator in schema public
  grant select, insert, update, delete on tables to app_runtime;
alter default privileges for role app_migrator in schema public
  grant usage, select on sequences to app_runtime;
SQL
MIGRATION_DATABASE_URL="$LAB_MIGRATION_URL" pnpm --filter @app/db exec prisma migrate deploy
# The lab's "prices forbidden" rule: no real area forbids prices since 02/12/2026.
psql "$LAB_MIGRATION_URL" -v ON_ERROR_STOP=1 -c \
  "insert into specialty_policies (specialty, rules) values ('lab_precos_proibidos', '{\"pricesForbidden\": true}') on conflict (specialty) do nothing"
echo "lab database $NAME ready"
