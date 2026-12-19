#!/usr/bin/env bash
# Run with --start to prepare services, or source to load an existing stack.
set -euo pipefail
stack_dir=.
export DARWINDEX_TEST_PROJECT=darwindex-t01
ports=5632
if [[ ( ${1:-} == --start || ${1:-} == --load ) && -n ${2:-} ]]; then
  stack_dir=$2
  DARWINDEX_TEST_PROJECT=$(basename "$stack_dir" | tr '[:upper:]' '[:lower:]')
  [[ $DARWINDEX_TEST_PROJECT =~ ^darwindex-ci-[a-z0-9]{10}$ ]]
  grep -Fxq "project_id = \"$DARWINDEX_TEST_PROJECT\"" "$stack_dir/supabase/config.toml"
  ports=5642
fi

if [[ ${1:-} == --start ]]; then
  storage_pid=
  if [[ $stack_dir != . ]]; then
    bash tests/helpers/storage.sh "$DARWINDEX_TEST_PROJECT" "${ports}3" &
    storage_pid=$!
  fi
  startup_status=0
  node_modules/.bin/supabase start --workdir "$stack_dir" \
    -x realtime,storage-api,imgproxy,studio,edge-runtime,logflare,vector,supavisor >/dev/null || startup_status=$?
  if [[ -n $storage_pid ]]; then
    wait "$storage_pid" || startup_status=$?
  fi
  if (( startup_status )); then exit "$startup_status"; fi
fi
local_status=$(node_modules/.bin/supabase status --workdir "$stack_dir" -o env)
local_value() { printf '%s\n' "$local_status" | sed -n "s/^${1}=\"\(.*\)\"$/\1/p"; }
export SUPABASE_URL=http://127.0.0.1:${ports}1
[[ $(local_value API_URL) == "$SUPABASE_URL" ]]
export SUPABASE_SERVICE_ROLE_KEY NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=$(local_value SERVICE_ROLE_KEY)
NEXT_PUBLIC_SUPABASE_ANON_KEY=$(local_value ANON_KEY)
: "${SUPABASE_SERVICE_ROLE_KEY:?}" "${NEXT_PUBLIC_SUPABASE_ANON_KEY:?}"
unset local_status
export NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL NEXT_PUBLIC_API_URL=http://127.0.0.1:56324
export H5_ORIGIN=http://127.0.0.1:3000 PORT=56324
export ADMIN_ORIGIN=http://127.0.0.1:3048
export R2_BUCKET_URL=http://127.0.0.1:${ports}3/observations
export R2_ACCESS_KEY_ID=private-local R2_SECRET_ACCESS_KEY=private-local-darwindex
export CATALOG_R2_BUCKET_URL=http://127.0.0.1:${ports}3/catalog
export CATALOG_R2_ACCESS_KEY_ID=catalog-local CATALOG_R2_SECRET_ACCESS_KEY=catalog-local-darwindex
export CATALOG_R2_WRITE_KEY_ID=writer-local CATALOG_R2_WRITE_SECRET=writer-local-darwindex
export NEXT_TELEMETRY_DISABLED=1
export CONTROLLED_SPECIES='Felis catus'
export WORKFLOW_LOCAL_BASE_URL=$NEXT_PUBLIC_API_URL NITRO_HOST=127.0.0.1
export PLAYER_SMTP_URL=smtp://127.0.0.1:${ports}6 PLAYER_MAIL_FROM=login@example.test
export ADMIN_SMTP_URL=$PLAYER_SMTP_URL ADMIN_MAIL_FROM=admin@example.test

if [[ ${1:-} == --start ]]; then
  if [[ $stack_dir == . ]]; then
    bash tests/helpers/storage.sh "$DARWINDEX_TEST_PROJECT" "${ports}3"
  fi
  node --import tsx tests/fixtures/bucket.ts
fi
