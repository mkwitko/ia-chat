#!/bin/sh
# Daily on the server (/etc/cron.daily/docker-prune): frees disk from old releases.
# Owner decision (30/11/2026): no old image of any project stays on the host. Removes every
# image no container (running or stopped) uses, plus unused build cache. Images stay in
# their registries, so a rollback is one pull.
docker image prune -af >/dev/null 2>&1
docker builder prune -af >/dev/null 2>&1
exit 0
