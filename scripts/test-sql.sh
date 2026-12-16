#!/usr/bin/env bash
# Rebuild a throwaway database from the Supabase stand-in + all migrations, then run the SQL rule tests.
# Usage: PGHOST=... PGPORT=... PGUSER=... [PGPASSWORD=...] scripts/test-sql.sh
# Exits non-zero on any failed assertion or SQL error. Never touches a database other than "sd_test".
set -euo pipefail
cd "$(dirname "$0")/.."
DB=sd_test
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/support/supabase_stub.sql
for f in supabase/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"; done
out=$(psql -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/001_schema_rules.test.sql 2>&1) || { echo "$out"; exit 1; }
if echo "$out" | grep -qE "ERROR|not ok|FAIL"; then echo "$out" | grep -E "ERROR|not ok|FAIL"; exit 1; fi
passes=$(echo "$out" | grep -c "NOTICE:  ok - " || true)
[ "$passes" -gt 0 ] || { echo "$out"; echo "No assertions ran"; exit 1; }
echo "SQL tests passed: $passes assertions"
