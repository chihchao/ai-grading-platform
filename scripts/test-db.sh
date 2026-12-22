#!/usr/bin/env bash
# 在暫時的本機 Postgres 上套用 migration 並跑 RLS 測試（不需要 Docker）。
# 需要 PostgreSQL 17：brew install postgresql@17
set -euo pipefail
export LC_ALL="${LC_ALL:-en_US.UTF-8}"

PG_BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@17/bin}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
PORT="${PGPORT_TEST:-55432}"

cleanup() {
  "$PG_BIN/pg_ctl" -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

"$PG_BIN/initdb" -D "$TMP/data" -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
"$PG_BIN/pg_ctl" -D "$TMP/data" -o "-p $PORT -k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null

PSQL=("$PG_BIN/psql" -h "$TMP" -p "$PORT" -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)
"${PSQL[@]}" -f "$ROOT/supabase/tests/local/stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "套用 $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
OUT="$("${PSQL[@]}" -f "$ROOT/supabase/tests/local/rls.test.sql" 2>&1)" || { echo "$OUT" | grep -E "ok -|FAIL|ERROR" ; exit 1; }
echo "$OUT" | grep -E "ok -" | sed 's/^.*NOTICE:  /  /'
echo "$OUT" | grep -q "ALL RLS TESTS PASSED" && echo "全部 $(echo "$OUT" | grep -c "ok -") 項通過"
