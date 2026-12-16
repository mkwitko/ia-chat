#!/bin/sh
# RN-13: unhealthy when the last archived WAL is older than 15 minutes (or archiving never worked),
# or when the last finished backup (full or differential, nightly) is older than 26 hours.
# Used as the backup service healthcheck; ops/health-alert.sh turns unhealthy into an e-mail.
set -eu

MAX_WAL_AGE_SECONDS=900
MAX_BACKUP_AGE_SECONDS=93600
LAST_OK=/tmp/pgbackrest/last-ok

age=$(psql -h /var/run/postgresql -U postgres -Atc \
  "select coalesce(extract(epoch from now() - last_archived_time), 999999)::int from pg_stat_archiver")
[ "$age" -le "$MAX_WAL_AGE_SECONDS" ] || { echo "WAL archive ${age}s old"; exit 1; }

last=$(cat "$LAST_OK" 2>/dev/null || echo 0)
backup_age=$(($(date -u +%s) - ${last:-0}))
[ "$backup_age" -le "$MAX_BACKUP_AGE_SECONDS" ] || { echo "last backup ${backup_age}s old"; exit 1; }
