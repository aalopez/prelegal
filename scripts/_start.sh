#!/usr/bin/env bash
# Shared by start-mac.sh and start-linux.sh: build and run Prelegal in Docker.
# Host port: PRELEGAL_PORT (default 8000). Only the "prelegal" container is touched.
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE=prelegal
CONTAINER=prelegal
PORT="${PRELEGAL_PORT:-8000}"

if ! [[ "$PORT" =~ ^[0-9]+$ ]] || (( 10#$PORT < 1 || 10#$PORT > 65535 )); then
  echo "PRELEGAL_PORT must be a port number (1-65535), got '$PORT'" >&2
  exit 1
fi
PORT=$((10#$PORT))

docker build -t "$IMAGE" .

# Replace our own previous container, if any.
if [[ -n "$(docker ps -aq --filter "name=^${CONTAINER}$")" ]]; then
  docker rm -f "$CONTAINER" >/dev/null
fi

# Something else listening on the port? Report it instead of failing in docker run.
if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  echo "Port $PORT is already in use by another process or container." >&2
  echo "Free it, or choose another port, e.g.: PRELEGAL_PORT=8001 scripts/start-linux.sh" >&2
  exit 1
fi

env_args=()
[[ -f .env ]] && env_args=(--env-file .env)
if ! docker run -d --name "$CONTAINER" -p "$PORT:8000" ${env_args[@]+"${env_args[@]}"} "$IMAGE" >/dev/null; then
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  exit 1
fi

for _ in $(seq 1 30); do
  if curl -fs --connect-timeout 2 --max-time 2 "http://localhost:$PORT/api/health" >/dev/null 2>&1; then
    echo "Backend available at http://localhost:$PORT"
    exit 0
  fi
  sleep 1
done
echo "Prelegal did not become healthy; recent logs:" >&2
docker logs --tail 50 "$CONTAINER" >&2
exit 1
