#!/bin/sh
# Daily on the server (/etc/cron.daily/docker-prune): frees disk from old releases.
# Shared Docker host: removes only this project's images that no container uses,
# plus dangling layers (untagged, garbage for every project).
PREFIX=ghcr.io/mkwitko/ia-chat
used=$(docker ps -a --format '{{.Image}}')
docker image ls --filter "reference=$PREFIX/*" --format '{{.Repository}}:{{.Tag}}' |
  grep -vxF "$used" | xargs -r docker rmi >/dev/null 2>&1
docker image prune -f >/dev/null 2>&1
exit 0
