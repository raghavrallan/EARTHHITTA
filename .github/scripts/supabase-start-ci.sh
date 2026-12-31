#!/usr/bin/env bash
# Start local Supabase for CI with port diagnostics and one retry.
# Excludes Mailpit: migration checks and DB tests never read :54324; a stale
# bind on 0.0.0.0:54324 has failed CI (test-db on PR #176, migrations on #180).
set -euo pipefail

log_ports() {
  echo "=== listeners on Supabase local ports ==="
  sudo ss -ltnp | grep -E ':5432[0-9]' || true
  echo "=== docker ps -a ==="
  docker ps -a
}

start_stack() {
  supabase start -x mailpit
}

log_ports
if ! start_stack; then
  echo "supabase start failed; stopping leftovers and retrying once"
  supabase stop --no-backup || true
  docker ps -aq --filter name=supabase_ | xargs -r docker rm -f
  sleep 5
  log_ports
  if ! start_stack; then
    echo "supabase start failed after retry"
    log_ports
    exit 1
  fi
fi
