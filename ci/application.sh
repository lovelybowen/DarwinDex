#!/usr/bin/env bash
# Run on an isolated runner after npm ci. Local runs use the installed Chromium.
set -euo pipefail
export PATH="$PWD/node_modules/.bin:$PATH"
unset DARWINDEX_NODE_PART
profile=${1:-application}
part=${2:-all}
suite=$profile
case "$part" in
  all|build) ;;
  browser|camera|management) suite=$(python3 ci/inventory.py --suite "$profile" "$part") ;;
  data|node) [[ $profile != www ]] || exit 2 ;;
  *) echo "Unexpected application job: $part" >&2; exit 2 ;;
esac
case "$profile" in
  application|www|h5|admin) ;;
  *) echo "Unknown application profile: $profile" >&2; exit 2 ;;
esac
verify_application_input() {
  if [[ -n ${HEAD_SHA:-} ]]; then
    verify_candidate
  elif [[ $(git rev-parse HEAD) != "$local_head" ]]; then
    echo "HEAD changed. Restart verification." >&2
    return 1
  fi
}
if [[ -z ${GITHUB_ACTIONS:-} ]]; then
  source "$(dirname "${BASH_SOURCE[0]}")/application_lock.sh"
  local_head=$(git rev-parse HEAD)
  acquire_application_lock
  verify_application_input
fi
# Direct local runs must also retire earlier results, even if startup fails.
if [[ $profile == application && -z ${GITHUB_ACTIONS:-} ]]; then
  if [[ $part == all && -n ${DARWINDEX_ISSUE:-} ]]; then
    python3 ci/local_event.py full_start || echo "Could not record full check" >&2
  fi
  if [[ -z ${DARWINDEX_APPLICATION_LOCK:-} ]]; then
    cache=$(git rev-parse --git-path darwindex-full.json)
    rm -f -- "$cache"
  fi
fi
export NEXT_PUBLIC_API_URL=http://127.0.0.1:56324 NEXT_TELEMETRY_DISABLED=1
workdir=$(mktemp -d -t darwindex-ci-XXXXXXXXXX)
project=$(basename "$workdir" | tr '[:upper:]' '[:lower:]')

# Each timed command owns its timer and writes one row, including on failure.
timed() (
  label=$1
  shift
  started=$SECONDS
  trap 'record "$?"' EXIT
  "$@"
)
record() {
  local line="| $label | $((SECONDS - started)) | $1 |"
  printf '%s\t%s\t%s\n' "$label" "$((SECONDS - started))" "$1" >> "$workdir/phases.tsv"
  echo "$line"
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    echo "$line" >> "$GITHUB_STEP_SUMMARY"
  fi
}
cleanup() {
  local status=$?
  # On failure, let any sibling finish before removing its workspace.
  wait
  if [[ -f "$workdir/supabase/config.toml" ]]; then
    supabase stop --project-id "$project" --no-backup || status=1
    if docker container inspect "$project-storage" >/dev/null 2>&1; then
      docker stop "$project-storage" >/dev/null || status=1
    fi
  fi
  if [[ -z ${GITHUB_ACTIONS:-} ]]; then
    verify_application_input || status=1
  fi
  python3 ci/evidence.py "$workdir" "${EVIDENCE_DIR:-$workdir/evidence}" "$profile" "$status" "$part" || {
    if [[ $status == 0 ]]; then status=1; fi
  }
  rm -rf -- "$workdir"
  exit "$status"
}
trap cleanup EXIT
export DARWINDEX_BROWSER_REPORT="$workdir/browser.json"
export DARWINDEX_NODE_REPORT="$workdir/node.jsonl"

contracts() {
  local comparison reduced
  git ls-files --error-unmatch packages/contracts/{player,admin}.{json,d.ts} \
    packages/design/tokens.css apps/api/src/database.types.ts >/dev/null
  npm run generate
  node ci/design.mjs
  git diff --exit-code -- packages/contracts packages/design apps/api/src/database.types.ts
  if [[ -n "${BASE_SHA:-}" ]]; then
    git rev-parse --verify "$BASE_SHA^{commit}" >/dev/null
    for contract in player admin; do
      spec="packages/contracts/$contract.json"
      echo "Checking $spec against $BASE_SHA"
      git show "$BASE_SHA:$spec" > "$workdir/previous.json"
      if cmp -s "$workdir/previous.json" "$spec"; then
        echo "$spec is byte-identical to the baseline"
      else
        comparison=$?
        if (( comparison != 1 )); then
          echo "Cannot compare $spec with its baseline" >&2
          return "$comparison"
        fi
        reduced="$workdir/$contract-diff"
        mkdir "$reduced"
        python3 "$(dirname "${BASH_SOURCE[0]}")/contract_paths.py" "$workdir/previous.json" "$spec" "$reduced"
        if [[ -e "$reduced/previous.json" || -e "$reduced/current.json" ]]; then
          openapi-diff "$reduced/previous.json" "$reduced/current.json"
        else
          openapi-diff "$workdir/previous.json" "$spec"
        fi
      fi
    done
  fi
}

# The CLI pulls these two images late, during database initialization.
# Prefetch only pinned local versions. The real startup handles cache misses.
prefetch() {
  supabase services -o json | jq -r '.[] | select(.name == "supabase/storage-api" or .name == "supabase/realtime") | "public.ecr.aws/\(.name):\(.local)"' |
    xargs -r -n1 -P2 bash -c 'docker image inspect "$1" >/dev/null 2>&1 || docker pull --quiet "$1"' _
}

static_checks() {
  local lint_pid=
  if [[ $profile == www && $part == build ]]; then
    timed "Lint" npm run lint &
    lint_pid=$!
  else
    timed "Lint" npm run lint
  fi
  timed "Types" npm run typecheck
  if [[ -n $lint_pid ]]; then wait "$lint_pid"; fi
  timed "Storybook build" npm run build:storybook
}

app_builds() {
  if [[ $suite != www ]]; then
    timed "API build" npm run build -w @darwindex/api
  fi
  # Camera tests use the player API only. This H5 build can overlap service startup.
  if [[ $suite == camera ]]; then
    timed "H5 build" npm run build -w @darwindex/h5
  elif [[ $suite != admin ]]; then
    timed "Website build" npm run build -w @darwindex/www
  fi
  if [[ $suite == application || $suite == admin ]]; then
    timed "Admin build" npm run build -w @darwindex/admin
  fi
}

database_types() {
  supabase gen types typescript --workdir "$workdir" --local --schema public |
    prettier --no-config --parser typescript > "$workdir/database.types.ts"
  diff -u apps/api/src/database.types.ts "$workdir/database.types.ts"
}
queue() {
  docker exec -i "supabase_db_$project" psql -U postgres -v ON_ERROR_STOP=1 < tests/migration/queue.sql
  {
    echo 'begin;'
    cat ci/first-release.sql ci/check-internal.sql ci/first-release.sql ci/check-internal.sql
    echo 'rollback;'
  } | docker exec -i "supabase_db_$project" psql -U postgres -v ON_ERROR_STOP=1
}
vercel_build() {
  NITRO_PRESET=vercel npm run build -w @darwindex/api
  test -s apps/api/.vercel/output/functions/.well-known/workflow/v1/flow.func/.vc-config.json
}

echo "Application profile: $profile"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  printf '### %s (overlapping phases)\n\n| Application phase | Seconds | Exit code |\n| --- | ---: | ---: |\n' "$profile" >> "$GITHUB_STEP_SUMMARY"
fi
if [[ $part != data && $part != node && ${INSTALL_CHROMIUM:-} == 1 ]]; then
  timed "Chromium" playwright install --with-deps --only-shell chromium &
  browser_pid=$!
fi
if [[ ${GITHUB_ACTIONS:-} == true && $profile != www && $part != build ]]; then
  prefetch &
  prefetch_pid=$!
fi

# The monolithic path is retained for local and nightly checks.
if [[ $part == all || $part == build ]]; then
  timed "Contracts and design" contracts
fi
if [[ $part == build ]]; then
  static_checks
  if [[ $profile == application ]]; then timed "Vercel API build" vercel_build; fi
  if [[ -n ${browser_pid:-} ]]; then wait "$browser_pid"; fi
  timed "Storybook examples" npm run test:storybook
  exit 0
fi
if [[ $part != data && $part != node ]]; then
  (
    if [[ $part == all ]]; then static_checks; fi
    app_builds
  ) &
  build_pid=$!
fi
if [[ $profile != www ]]; then
  mkdir "$workdir/supabase"
  cp -R supabase/migrations "$workdir/supabase/"
  sed -e "s/^project_id = .*/project_id = \"$project\"/" -e 's/port = 5632/port = 5642/g' \
    supabase/config.toml > "$workdir/supabase/config.toml"
  timed "Supabase and storage startup" bash tests/local.sh --start "$workdir" &
  services_pid=$!
  if [[ $suite == camera ]]; then
    wait "$build_pid"
    unset build_pid
    if [[ -n ${browser_pid:-} ]]; then
      wait "$browser_pid"
      unset browser_pid
    fi
    DARWINDEX_BROWSER_REPORT="$workdir/mock.json" DARWINDEX_E2E=camera-mock timed "Mock camera tests" npm run e2e
    suite=camera-live
  fi
  wait "$services_pid"
  source tests/local.sh --load "$workdir"
  if [[ -n ${prefetch_pid:-} ]]; then
    wait "$prefetch_pid" || echo "Optional image prefetch missed; service startup succeeded."
  fi
fi
if [[ -n ${build_pid:-} ]]; then
  if [[ $part == browser && $suite == www ]]; then
    timed "H5 build" npm run build -w @darwindex/h5 &
    h5_pid=$!
  fi
  wait "$build_pid"
fi
# H5 needs the isolated anon key for guest regressions. Website tests intercept
# player requests and only need the local H5 build for language sharing.
if [[ -n ${build_pid:-} && -z ${h5_pid:-} && $suite != admin && $suite != camera ]]; then
  timed "H5 build" npm run build -w @darwindex/h5 &
  h5_pid=$!
fi
if [[ ( $part == all || $part == data ) && $profile != www ]]; then
  if [[ $profile == application ]]; then
    timed "Discovery fixtures" python3 ci/discovery_test.py
    timed "Browser inventory" python3 ci/inventory.py --list
  fi
  timed "Generated database types" database_types
  timed "Queue and cutover" queue
  timed "Migration rehearsals" bash tests/migration/upgrade.sh | tee "$workdir/migration.log"
  timed "Guest API" node --import tsx tests/migration/guest-api.ts
fi
if [[ $part == data || $part == node ]]; then
  export DARWINDEX_NODE_PART="$part"
fi
if [[ $part == data || $part == node || ( $part == all && $profile != www ) ]]; then
  timed "Node tests" npm test | tee "$workdir/node.tap"
  if [[ $part != all ]]; then exit 0; fi
fi
if [[ -n ${h5_pid:-} ]]; then wait "$h5_pid"; fi
if [[ -n ${browser_pid:-} ]]; then wait "$browser_pid"; fi
if [[ $part == all ]]; then timed "Storybook examples" npm run test:storybook; fi
DARWINDEX_E2E="$suite" timed "Browser tests" npm run e2e
if [[ $part == all && $profile == application ]]; then timed "Vercel API build" vercel_build; fi
