#!/usr/bin/env bash
# Start Prelegal (Docker). Optional: PRELEGAL_PORT=8001 scripts/start-*.sh
exec bash "$(dirname "$0")/_start.sh" "$@"
