#!/bin/sh
# Every 10 minutes on the server (/etc/cron.d/health-alert): e-mails the operator when the root disk is
# nearly full, the database is near max_connections, a container of this compose project is unhealthy
# or down (the backup service turns unhealthy on a stale WAL or backup), or the API health route fails
# behind the edge. One e-mail per distinct problem per 6 hours, one "resolvido" when it clears.
# Secrets are read from .env at runtime (never sourced: values with $ are single-quoted there).
# Overrides for tests: DISK_THRESHOLD, CONN_THRESHOLD, DEPLOY_PATH, STATE_DIR.
DEPLOY_PATH=${DEPLOY_PATH:-/opt/consultorio-aberto}
STATE_DIR=${STATE_DIR:-/var/tmp/health-alert}
DISK_THRESHOLD=${DISK_THRESHOLD:-85}
CONN_THRESHOLD=${CONN_THRESHOLD:-80}
PROJECT=${COMPOSE_PROJECT:-consultorio-aberto}
PANEL_HOST=${PANEL_HOST:-app.consultorioaberto.com.br}
REPEAT_SECONDS=21600
FROM='Consultório Aberto <nao-responda@consultorioaberto.com.br>'
mkdir -p "$STATE_DIR"
now=$(date +%s)
problems="$STATE_DIR/.current"
: > "$problems"

env_value() {
  sed -n "s/^$1=//p" "$DEPLOY_PATH/.env" | head -n 1 | sed "s/^['\"]//;s/['\"]\$//"
}

# send_mail SUBJECT BODY: prints the HTTP status of Resend's API.
send_mail() {
  to=$(env_value OPERATOR_EMAILS | cut -d, -f1 | tr -d ' ')
  [ -n "$to" ] || { echo "no OPERATOR_EMAILS" >&2; return 1; }
  # Subject and body are our own text; escape backslashes and quotes for JSON, join lines with \n.
  esc() { printf '%s' "$1" | sed 's/\\/\\\\/g;s/"/\\"/g' | awk 'BEGIN{ORS="\\n"}1'; }
  payload=$(printf '{"from":"%s","to":["%s"],"subject":"%s","text":"%s"}' "$FROM" "$to" "$(esc "$1" | sed 's/\\n$//')" "$(esc "$2")")
  # The key goes through a curl config on stdin, so it never shows in the process list.
  printf 'header = "Authorization: Bearer %s"\n' "$(env_value RESEND_API_KEY)" |
    curl -sS -o /dev/null -w '%{http_code}\n' --max-time 20 -K - \
      -H 'Content-Type: application/json' -d "$payload" https://api.resend.com/emails
}

add_problem() { printf '%s|%s\n' "$1" "$2" >> "$problems"; }

usage=$(df -P / | awk 'NR==2{gsub("%","",$5);print $5}')
[ "$usage" -ge "$DISK_THRESHOLD" ] && add_problem disk "O disco raiz está com ${usage}% de uso (limite ${DISK_THRESHOLD}%)."

docker ps -a --filter "label=com.docker.compose.project=$PROJECT" \
  --format '{{.Label "com.docker.compose.service"}}|{{.State}}|{{.Status}}' |
while IFS='|' read -r svc state status; do
  case "$state|$status" in
    exited*'Exited (0)'*) ;; # one-shot service (migrate) finished fine
    running*unhealthy*) echo "container-$svc|O serviço $svc está unhealthy ($status)." ;;
    running*) ;;
    *) echo "container-$svc|O serviço $svc não está rodando ($status)." ;;
  esac
done >> "$problems"

docker compose -p "$PROJECT" -f "$DEPLOY_PATH/docker-compose.prod.yml" exec -T edge \
  curl -fsS -o /dev/null --max-time 10 -H "Host: $PANEL_HOST" http://127.0.0.1:80/health >/dev/null 2>&1 ||
  add_problem api-health "A rota /health da API não responde pelo edge."

# RN-15: connections in use near max_connections (one is reserved for this check's own session).
conn=$(docker compose -p "$PROJECT" -f "$DEPLOY_PATH/docker-compose.prod.yml" exec -T postgres \
  psql -U postgres -d app -Atc \
  "select (100 * count(*) / current_setting('max_connections')::int) from pg_stat_activity" 2>/dev/null)
[ -n "$conn" ] && [ "$conn" -ge "$CONN_THRESHOLD" ] &&
  add_problem db-connections "O banco está com ${conn}% das conexões em uso (limite ${CONN_THRESHOLD}%)."

# New or stale problems: send, then record the time.
while IFS='|' read -r key msg; do
  [ -n "$key" ] || continue
  last=$(cat "$STATE_DIR/$key" 2>/dev/null || echo 0)
  [ $((now - last)) -ge $REPEAT_SECONDS ] || continue
  code=$(send_mail "[Consultório Aberto] Alerta: $key" "$msg
Servidor: $(hostname). Verifique com: docker compose -f $DEPLOY_PATH/docker-compose.prod.yml ps")
  echo "alert $key -> HTTP $code"
  case "$code" in 2*) echo "$now" > "$STATE_DIR/$key" ;; esac
done < "$problems"

# Cleared problems: a state file without a current problem.
for f in "$STATE_DIR"/*; do
  [ -f "$f" ] || continue
  key=$(basename "$f")
  grep -q "^$key|" "$problems" && continue
  code=$(send_mail "[Consultório Aberto] Resolvido: $key" "O problema \"$key\" foi resolvido.")
  echo "resolved $key -> HTTP $code"
  case "$code" in 2*) rm -f "$f" ;; esac
done
exit 0
