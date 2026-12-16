#!/usr/bin/env bash
# Run on an isolated runner with Docker and Chromium, after npm ci.
set -euo pipefail
export PATH="$PWD/node_modules/.bin:$PATH"
git ls-files --error-unmatch packages/contracts/player.json packages/contracts/player.d.ts \
  packages/design/tokens.css apps/api/src/database.types.ts >/dev/null
npm run generate
node ci/design.mjs
if [[ -n "${BASE_SHA:-}" ]]; then
  git rev-parse --verify "$BASE_SHA^{commit}" >/dev/null
  spec=packages/contracts/player.json
  if git cat-file -e "$BASE_SHA:$spec" 2>/dev/null; then
    previous=$(mktemp --suffix=.json)
    git show "$BASE_SHA:$spec" > "$previous"
    openapi-diff "$previous" "$spec"
  else
    echo "Initial player contract. No previous version on base."
  fi
fi

bash tests/storage.sh
# Do not print local credentials from the CLI.
supabase start -x realtime,storage-api,imgproxy,inbucket,studio,edge-runtime,logflare,vector,supavisor >/dev/null
source tests/local.sh
node --import tsx tests/bucket.ts
supabase gen types typescript --local --schema public | prettier --no-config --parser typescript > apps/api/src/database.types.ts
git diff --exit-code -- packages/contracts packages/design apps/api/src/database.types.ts
docker exec -i supabase_db_darwindex-t01 psql -U postgres -v ON_ERROR_STOP=1 < tests/queue.sql
bash tests/upgrade.sh
node --import tsx tests/guest-api.ts
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
NITRO_PRESET=vercel npm run build -w @darwindex/api
test -s apps/api/.vercel/output/functions/.well-known/workflow/v1/flow.func/.vc-config.json
