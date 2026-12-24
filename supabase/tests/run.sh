#!/usr/bin/env bash
# Runs the access tests on a throwaway Postgres 16 that only listens on a local socket.
# It never reads .env and has no way to reach a Supabase project.
#   supabase/tests/run.sh            the schema as it is now, and an existing database upgraded with hardening.sql
#   supabase/tests/run.sh before     the schema before hardening.sql, to see what it fixes
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="${PGBIN:-/usr/lib/postgresql/16/bin}"
dir="$(mktemp -d /tmp/payshare-pg.XXXXXX)"
run() { "$@"; }
if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; run() { runuser -u postgres -- "$@"; }; fi
cleanup() { run "$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"; }
trap cleanup EXIT
cd /tmp
run "$bin/initdb" -D "$dir/data" -U postgres -A trust >/dev/null
run "$bin/pg_ctl" -D "$dir/data" -o "-k $dir -c listen_addresses='' -c fsync=off" -l "$dir/log" -w start >/dev/null
cd "$here/../.."
PGHOST="$dir" PGUSER=postgres VARIANTS="${1:-now}" node --test --experimental-strip-types supabase/tests/access.test.ts
