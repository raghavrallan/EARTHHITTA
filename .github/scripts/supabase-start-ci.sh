#!/usr/bin/env bash
# Start local Supabase for CI with port diagnostics and one retry.
# Excludes Mailpit: migration checks and DB tests never read :54324; a stale
# bind on 0.0.0.0:54324 has failed CI (test-db on PR #176, migrations on #180).
# Retry only on bind/port errors so a real migration SQL failure fails once.
set -euo pipefail

log_ports() {
  echo "=== listeners on Supabase local ports ==="
  sudo ss -ltnp | grep -E ':5432[0-9]' || true
  echo "=== docker ps -a ==="
  docker ps -a
}

is_port_bind_error() {
  printf '%s\n' "$1" | grep -Eqi \
    'address already in use|port is already allocated|failed to bind|\bbind\b|54324|5432[0-9]'
}

log_ports
start_out=""
start_rc=0
set +e
start_out="$(supabase start -x mailpit 2>&1)"
start_rc=$?
set -e
printf '%s\n' "$start_out"
if [ "$start_rc" -eq 0 ]; then
  exit 0
fi

if ! is_port_bind_error "$start_out"; then
  echo "supabase start failed (not a port/bind error); not retrying"
  exit "$start_rc"
fi

echo "supabase start failed with a port/bind error; stopping leftovers and retrying once"
supabase stop --no-backup || true
docker ps -aq --filter name=supabase_ | xargs -r docker rm -f
sleep 5
log_ports
if ! supabase start -x mailpit; then
  echo "supabase start failed after retry"
  log_ports
  exit 1
fi
