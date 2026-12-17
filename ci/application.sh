#!/usr/bin/env bash
# Run on an isolated runner with Docker and Chromium, after npm ci.
set -euo pipefail
export PATH="$PWD/node_modules/.bin:$PATH"
workdir=$(mktemp -d -t darwindex-ci-XXXXXXXXXX)
project=$(basename "$workdir" | tr '[:upper:]' '[:lower:]')
cleanup() {
  local status=$?
  if [[ -f "$workdir/supabase/config.toml" ]]; then
    supabase stop --project-id "$project" --no-backup || status=1
  fi
  if docker container inspect "$project-storage" >/dev/null 2>&1; then
    docker stop "$project-storage" >/dev/null || status=1
  fi
  rm -rf -- "$workdir"
  exit "$status"
}
trap cleanup EXIT
git ls-files --error-unmatch packages/contracts/player.json packages/contracts/player.d.ts \
  packages/design/tokens.css apps/api/src/database.types.ts >/dev/null
npm run generate
node ci/design.mjs
if [[ -n "${BASE_SHA:-}" ]]; then
  git rev-parse --verify "$BASE_SHA^{commit}" >/dev/null
  spec=packages/contracts/player.json
  if git cat-file -e "$BASE_SHA:$spec" 2>/dev/null; then
    previous="$workdir/previous.json"
    git show "$BASE_SHA:$spec" > "$previous"
    openapi-diff "$previous" "$spec"
  else
    echo "Initial player contract. No previous version on base."
  fi
fi

# Never reuse the developer's database, even in a fresh checkout.
mkdir "$workdir/supabase"
cp -R supabase/migrations "$workdir/supabase/"
sed -e "s/^project_id = .*/project_id = \"$project\"/" -e 's/port = 5632/port = 5642/g' \
  supabase/config.toml > "$workdir/supabase/config.toml"
source tests/local.sh --start "$workdir"
supabase gen types typescript --workdir "$workdir" --local --schema public | prettier --no-config --parser typescript > apps/api/src/database.types.ts
git diff --exit-code -- packages/contracts packages/design apps/api/src/database.types.ts
docker exec -i "supabase_db_$project" psql -U postgres -v ON_ERROR_STOP=1 < tests/queue.sql
# Exercise the production-only cutover on a fresh database without changing test defaults.
{
  echo 'begin;'
  cat ci/first-release.sql ci/check-internal.sql ci/first-release.sql ci/check-internal.sql
  echo 'rollback;'
} | docker exec -i "supabase_db_$project" psql -U postgres -v ON_ERROR_STOP=1
bash tests/upgrade.sh
node --import tsx tests/guest-api.ts
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
NITRO_PRESET=vercel npm run build -w @darwindex/api
test -s apps/api/.vercel/output/functions/.well-known/workflow/v1/flow.func/.vc-config.json
