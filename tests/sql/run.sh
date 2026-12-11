#!/usr/bin/env bash
# Recreates a test database, applies shim + migrations + seed (+ optional scenario file).
set -euo pipefail
H="${PGHOST:-/tmp/pgsock}"; P="${PGPORT:-5433}"; U="${PGUSER:-postgres}"
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
psql -h "$H" -p "$P" -U "$U" -q -c "drop database if exists winnet_test" -c "create database winnet_test"
run() { psql -h "$H" -p "$P" -U "$U" -d winnet_test -v ON_ERROR_STOP=1 -q -f "$1"; }
for r in anon authenticated service_role; do psql -h "$H" -p "$P" -U "$U" -q -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname='$r') then execute 'create role $r nologin'; end if; end \$\$" ; done
psql -h "$H" -p "$P" -U "$U" -d winnet_test -q -v ON_ERROR_STOP=1 -c "alter role service_role bypassrls" >/dev/null
sed '/^create role/d' "$DIR/tests/sql/supabase_shim.sql" > /tmp/shim.sql && run /tmp/shim.sql
for f in "$DIR"/supabase/migrations/*.sql; do echo "-> $(basename "$f")"; sed '/create extension if not exists pg_net/d' "$f" > /tmp/mig.sql; run /tmp/mig.sql; done
echo "-> seed.sql"; run "$DIR/supabase/seed.sql"
if [ "${1:-}" != "" ]; then echo "-> $1"; run "$1"; fi
echo OK
