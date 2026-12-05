#!/usr/bin/env bash
# Runs the API and race tests against a throwaway PostgreSQL 18 in Docker.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
name=baai-test-pg
port=55440
docker run -d --rm --name "$name" -e POSTGRES_HOST_AUTH_METHOD=trust -p "127.0.0.1:$port:5432" postgres:18 >/dev/null
trap 'docker stop "$name" >/dev/null' EXIT
for _ in $(seq 1 60); do
  docker exec "$name" pg_isready -h 127.0.0.1 -q && break
  sleep 1
done
docker exec "$name" pg_isready -h 127.0.0.1 -q
npm run build >/dev/null
TEST_DATABASE_URL="postgres://postgres@127.0.0.1:$port/postgres" node --test --test-concurrency=1 \
  tests/worker.test.mjs tests/knowledge.test.mjs tests/learning.test.mjs tests/social.test.mjs \
  tests/google.test.mjs tests/entra.test.mjs tests/concurrency.test.mjs tests/insights.test.mjs tests/flex.test.mjs tests/help.test.mjs tests/collab.test.mjs tests/uat.test.mjs tests/admin.test.mjs tests/roles.test.mjs tests/trash.test.mjs tests/logs.test.mjs tests/uat-artifact.test.mjs tests/backend-perf.test.mjs tests/adapter.test.mjs tests/calendar-contract.test.mjs
