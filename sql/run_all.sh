#!/usr/bin/env bash
# Usage: ./run_all.sh [database]   (default: expensi)  - needs PostgreSQL 14+ and psql
set -euo pipefail
DB="${1:-expensi}"
cd "$(dirname "$0")"
createdb "$DB" 2>/dev/null || true
for f in 01_schema.sql 02_seed.sql 04_functions.sql 03_queries.sql 05_demo_and_tests.sql; do
  echo "==> $f"; psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$f"
done
echo "Optional: psql -d $DB -f 06_performance.sql   (index benchmark, superuser, rolls back)"
