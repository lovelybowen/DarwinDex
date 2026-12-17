#!/usr/bin/env bash
set -euo pipefail
[[ $DEPLOY_ENV == develop && -n $PGPASSWORD ]]
[[ $SUPABASE_PROJECT_REF =~ ^[a-z0-9]{20}$ ]]
[[ $DB_POOLER =~ ^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$ ]]
[[ $(git rev-parse HEAD) == "$(gh api repos/lovelybowen/DarwinDex/branches/develop --jq .commit.sha)" ]]
unset GH_TOKEN
# Use the session pooler. Keep the password out of URLs and command arguments.
db="postgresql://postgres.${SUPABASE_PROJECT_REF}@${DB_POOLER}:5432/postgres?sslmode=require"
node_modules/.bin/supabase db push --skip-vault --db-url "$db" --yes
