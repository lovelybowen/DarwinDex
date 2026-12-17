#!/usr/bin/env bash
# Run after committing, with origin/master fetched. CI independently computes the PR scope.
set -euo pipefail
case "${1:-}" in
  ""|--full) ;;
  *) echo "Usage: bash ci/local.sh [--full]" >&2; exit 2 ;;
esac
[[ -z "$(git status --porcelain)" ]] || { echo "Verify a clean commit" >&2; exit 1; }
export BASE_SHA HEAD_SHA
BASE_SHA=$(git rev-parse origin/master)
HEAD_SHA=$(git rev-parse HEAD)
scope=$(git diff --no-renames --name-only -z "$BASE_SHA...$HEAD_SHA" | python3 ci/verify.py scope)
echo "Local verification for $HEAD_SHA against $BASE_SHA, PR scope $scope"
bash ci/baseline.sh
if [[ ${1:-} == --full ]]; then scope='["application"]'; fi
case "$scope" in
  '[]') echo "Baseline complete" ;;
  '["www"]'|'["h5"]'|'["admin"]')
    node ci/design.mjs
    npm run lint
    npm run typecheck
    echo "Record feature-specific checks and review. The PR runs the selected integration suite."
    ;;
  *) bash ci/application.sh application ;;
esac
