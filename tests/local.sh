#!/usr/bin/env bash
# Source in a shell reserved for the disposable local Supabase and S3 instances.
set -euo pipefail
local_status=$(node_modules/.bin/supabase status -o env)
local_value() { printf '%s\n' "$local_status" | sed -n "s/^${1}=\"\(.*\)\"$/\1/p"; }
export SUPABASE_URL=http://127.0.0.1:56321
[[ $(local_value API_URL) == "$SUPABASE_URL" ]]
export SUPABASE_SERVICE_ROLE_KEY NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=$(local_value SERVICE_ROLE_KEY)
NEXT_PUBLIC_SUPABASE_ANON_KEY=$(local_value ANON_KEY)
: "${SUPABASE_SERVICE_ROLE_KEY:?}" "${NEXT_PUBLIC_SUPABASE_ANON_KEY:?}"
export NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL NEXT_PUBLIC_API_URL=http://127.0.0.1:56324
export H5_ORIGIN=http://127.0.0.1:3000 PORT=56324
export R2_BUCKET_URL=http://127.0.0.1:56323/observations
export R2_ACCESS_KEY_ID=local-only R2_SECRET_ACCESS_KEY=local-only-darwindex
export NEXT_TELEMETRY_DISABLED=1
export CONTROLLED_SPECIES='Felis catus'
export WORKFLOW_LOCAL_BASE_URL=$NEXT_PUBLIC_API_URL NITRO_HOST=127.0.0.1
export PLAYER_SMTP_URL=smtp://127.0.0.1:56326 PLAYER_MAIL_FROM=login@example.test
