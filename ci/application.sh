#!/usr/bin/env bash
# Run on an isolated runner with Docker and Chromium, after npm ci.
set -euo pipefail
export PATH="$PWD/node_modules/.bin:$PATH"
workdir=$(mktemp -d -t darwindex-ci-XXXXXXXXXX)
project=$(basename "$workdir" | tr '[:upper:]' '[:lower:]')
# Keep commands in this shell so errexit, pipefail and sourced exports still work.
stage_started=$SECONDS
stage_name=
stage() {
  if [[ -n "$stage_name" ]]; then
    local line="| $stage_name | $((SECONDS - stage_started)) | ${2:-0} |"
    echo "$line"
    if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
      echo "$line" >> "$GITHUB_STEP_SUMMARY"
    fi
  fi
  stage_name=$1
  stage_started=$SECONDS
}
cleanup() {
  local status=$?
  stage "" "$status" || status=1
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
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  printf '| Application phase | Seconds | Exit code |\n| --- | ---: | ---: |\n' >> "$GITHUB_STEP_SUMMARY"
fi
stage "Contracts and design"
git ls-files --error-unmatch packages/contracts/{player,admin}.{json,d.ts} \
  packages/design/tokens.css apps/api/src/database.types.ts >/dev/null
npm run generate
node ci/design.mjs
if [[ -n "${BASE_SHA:-}" ]]; then
  git rev-parse --verify "$BASE_SHA^{commit}" >/dev/null
  for contract in player admin; do
    spec="packages/contracts/$contract.json"
    echo "Checking $spec against $BASE_SHA"
    git show "$BASE_SHA:$spec" > "$workdir/previous.json"
    openapi-diff "$workdir/previous.json" "$spec"
  done
fi

stage "Supabase and storage startup"
# Never reuse the developer's database, even in a fresh checkout.
mkdir "$workdir/supabase"
cp -R supabase/migrations "$workdir/supabase/"
sed -e "s/^project_id = .*/project_id = \"$project\"/" -e 's/port = 5632/port = 5642/g' \
  supabase/config.toml > "$workdir/supabase/config.toml"
source tests/local.sh --start "$workdir"
stage "Generated types and tracked files"
supabase gen types typescript --workdir "$workdir" --local --schema public | prettier --no-config --parser typescript > apps/api/src/database.types.ts
git diff --exit-code -- packages/contracts packages/design apps/api/src/database.types.ts
stage "Queue and cutover"
docker exec -i "supabase_db_$project" psql -U postgres -v ON_ERROR_STOP=1 < tests/queue.sql
# Exercise the production-only cutover on a fresh database without changing test defaults.
{
  echo 'begin;'
  cat ci/first-release.sql ci/check-internal.sql ci/first-release.sql ci/check-internal.sql
  echo 'rollback;'
} | docker exec -i "supabase_db_$project" psql -U postgres -v ON_ERROR_STOP=1
stage "Migration rehearsals and guest API"
bash tests/upgrade.sh
node --import tsx tests/guest-api.ts
stage "Lint and types"
npm run lint
npm run typecheck
stage "Node tests"
npm test
stage "Four application builds"
npm run build
stage "Browser tests"
npm run e2e
stage "Vercel API build"
NITRO_PRESET=vercel npm run build -w @darwindex/api
test -s apps/api/.vercel/output/functions/.well-known/workflow/v1/flow.func/.vc-config.json
