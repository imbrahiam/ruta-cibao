#!/bin/bash
# scripts/check.sh: everything that must pass before a PR. Used by the Claude Stop hook, cloud
# sessions and CI. Works on Ubuntu from a fresh clone; installs and starts only what's missing.
# CI (.github/workflows/ci.yml) runs the same steps plus the storage and account deletion suites and the build.
set -uo pipefail
cd "$(dirname "$0")/.."

failed=()
step() { # step "name" command...
  local name=$1; shift
  echo "::group::$name"
  if "$@"; then echo "ok: $name"; else echo "FAILED: $name"; failed+=("$name"); fi
  echo "::endgroup::"
}

# Lets the hook be tested without breaking real code: CHECK_SELFTEST_FAIL=1 scripts/check.sh
[ "${CHECK_SELFTEST_FAIL:-}" = "1" ] && step "selftest (forced failure)" false

# --- setup: install dependencies only when they're missing or stale ---
if [ ! -d node_modules ] || [ bun.lock -nt node_modules ]; then step "install" bun install --frozen-lockfile; fi

# --- services: PostGIS + pgvector built from infra/postgres, as in CI. CI passes DATABASE_URL and
# runs its own; otherwise use ruta-check-postgres on port 55434 with CI's test values. ---
if [ -z "${DATABASE_URL:-}" ]; then
  if ! docker ps --format '{{.Names}}' | grep -qx ruta-check-postgres; then
    docker image inspect ruta-cibao-postgres >/dev/null 2>&1 || step "build postgres image" docker build -q -t ruta-cibao-postgres infra/postgres
    docker rm -f ruta-check-postgres >/dev/null 2>&1
    step "test database" docker run -d --name ruta-check-postgres -p 127.0.0.1:55434:5432 \
      -e POSTGRES_USER=ruta -e POSTGRES_PASSWORD=ruta -e POSTGRES_DB=ruta_cibao_tests ruta-cibao-postgres
    for _ in $(seq 60); do docker exec ruta-check-postgres pg_isready -U ruta -d ruta_cibao_tests >/dev/null 2>&1 && break; sleep 2; done
  fi
  export DATABASE_URL=postgresql://ruta:ruta@localhost:55434/ruta_cibao_tests
  export APP_URL=http://localhost:3000 NEXT_PUBLIC_APP_URL=http://localhost:3000 EXPO_PUBLIC_API_ORIGIN=http://localhost:3000
  export BETTER_AUTH_SECRET=ci-secret-value-that-is-long-enough-000 BETTER_AUTH_URL=http://localhost:3000
  export APP_ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000
  export JOBS_ENABLED=0 STAFF_STEP_UP_REQUIRED=1
fi

# --- checks: same commands as CI ---
step "typecheck" bun run typecheck
step "lint" bun run lint
step "documentation drift" bun run check:docs
step "quality gates" bun run check:quality
step "unit tests" bun run test
step "migrations" bun run db:migrate
step "database guarantees" env RUN_DB_TESTS=1 bun test apps/web/tests

if [ ${#failed[@]} -gt 0 ]; then
  printf '\n%d check(s) failed:\n' "${#failed[@]}"
  printf '  - %s\n' "${failed[@]}"
  exit 1
fi
echo; echo "All checks passed."
