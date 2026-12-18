#!/usr/bin/env bash
# Run after committing, with origin/master fetched. CI independently computes the PR scope.
set -euo pipefail
full=false
reuse=false
for option in "$@"; do
  case "$option" in
    --full) full=true ;;
    --reuse) reuse=true ;;
    *) echo "Usage: bash ci/local.sh [--full] [--reuse]" >&2; exit 2 ;;
  esac
done
[[ -z "$(git status --porcelain)" ]] || { echo "Verify a clean commit" >&2; exit 1; }
export BASE_SHA HEAD_SHA
BASE_SHA=$(git rev-parse origin/master)
HEAD_SHA=$(git rev-parse HEAD)
scratch=
finish_local() {
  local status=$?
  if [[ -n ${started:-} ]]; then
    python3 ci/local_event.py local_end "$started" "$status" || echo "Could not record local result" >&2
  fi
  if [[ -n $scratch ]]; then rm -rf -- "$scratch"; fi
}
started=
if [[ -n ${DARWINDEX_ISSUE:-} ]]; then
  started=$(python3 ci/local_event.py local_start) || echo "Could not record local start" >&2
fi
trap finish_local EXIT
scope=$(git diff --no-renames --name-only -z "$BASE_SHA...$HEAD_SHA" | python3 ci/verify.py scope)
echo "Local verification for $HEAD_SHA against $BASE_SHA, PR scope $scope"
bash ci/baseline.sh
if "$full"; then scope='["application"]'; fi
case "$scope" in
  '[]') echo "Baseline complete" ;;
  '["www"]'|'["h5"]'|'["admin"]')
    node ci/design.mjs
    npm run lint
    npm run typecheck
    echo "Record feature-specific checks and review. The PR runs the selected integration suite."
    ;;
  *)
    cache=$(git rev-parse --git-path darwindex-full.json)
    if "$reuse" && [[ -z ${EVIDENCE_DIR:-} ]] && python3 ci/local_report.py "$cache"; then
      echo "Reused full report: $cache"
      exit 0
    fi
    # Invalidate before starting, so a failed retry cannot resurrect an older pass.
    rm -f -- "$cache"
    if [[ -z ${EVIDENCE_DIR:-} ]]; then
      scratch=$(mktemp -d)
      export EVIDENCE_DIR="$scratch/evidence"
    fi
    bash ci/application.sh application
    python3 ci/local_report.py "$cache" "$EVIDENCE_DIR/report.json"
    echo "Full application report: $cache"
    ;;
esac
