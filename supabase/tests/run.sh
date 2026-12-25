#!/usr/bin/env bash
# Testa migrações e permissões em um Postgres temporário. Não acessa o projeto real.
# Uso: bash supabase/tests/run.sh
set -euo pipefail

tests_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
migrations_dir="$tests_dir/../migrations"
pg_bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
if [ -z "$pg_bin" ]; then
  echo "Postgres não encontrado em /usr/lib/postgresql." >&2
  exit 1
fi

work_dir="$(mktemp -d /tmp/coupledin-db.XXXXXX)"

# O Postgres se recusa a rodar como root.
as_server() {
  if [ "$(id -u)" = 0 ]; then (cd / && runuser -u postgres -- "$@"); else "$@"; fi
}

cleanup() {
  as_server "$pg_bin/pg_ctl" -D "$work_dir/data" stop -m immediate >/dev/null 2>&1 || true
  rm -rf "$work_dir"
}
trap cleanup EXIT

if [ "$(id -u)" = 0 ]; then chown postgres "$work_dir"; fi
as_server "$pg_bin/initdb" -D "$work_dir/data" -U postgres -A trust >/dev/null
as_server "$pg_bin/pg_ctl" -D "$work_dir/data" -l "$work_dir/log" -w \
  -o "-k $work_dir -c listen_addresses= -c wal_level=logical" start >/dev/null

run_sql() { # banco arquivo
  psql -X -q -h "$work_dir" -U postgres -d "$1" -v ON_ERROR_STOP=1 -o /dev/null -f "$2"
}

export PGOPTIONS="-c client_min_messages=warning"
createdb -h "$work_dir" -U postgres base
run_sql base "$tests_dir/stub.sql"
for migration in "$migrations_dir"/*.sql; do run_sql base "$migration"; done

failed=0
for test in "$tests_dir"/*.test.sql; do
  createdb -h "$work_dir" -U postgres -T base current_test
  if run_sql current_test "$test"; then
    echo "PASS $(basename "$test")"
  else
    echo "FAIL $(basename "$test")"
    failed=1
  fi
  dropdb -h "$work_dir" -U postgres current_test
done
exit "$failed"
