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
source "$(dirname "${BASH_SOURCE[0]}")/application_lock.sh"
unset DARWINDEX_APPLICATION_LOCK
export BASE_SHA HEAD_SHA
BASE_SHA=$(git rev-parse origin/master)
HEAD_SHA=$(git rev-parse HEAD)
verify_candidate
scratch=
finish_local() {
  local status=$?
  if [[ -n ${started:-} ]]; then
    python3 ci/local_event.py local_end "$started" "$status" || echo "Could not record local result" >&2
  fi
  if [[ -n $scratch ]]; then rm -rf -- "$scratch"; fi
}
started=
if [[ $(git branch --show-current) =~ ^parallel/([1-9][0-9]{0,9})- ]]; then
  export DARWINDEX_ISSUE="${BASH_REMATCH[1]}"
fi
if [[ -n ${DARWINDEX_ISSUE:-} ]]; then
  started=$(python3 ci/local_event.py local_start) || echo "Could not record local start" >&2
fi
trap finish_local EXIT
trap 'exit 143' TERM
if "$full" || [[ -n ${EVIDENCE_DIR:-} ]]; then
  tier=full
else
  tier=$(python3 ci/local_scope.py)
fi
echo "Local verification for $HEAD_SHA against $BASE_SHA, local tier $tier"
bash ci/baseline.sh
case "$tier" in
  baseline) echo "Baseline complete. Record any task-specific evidence and review." ;;
  static)
    npm run generate
    verify_candidate
    node ci/design.mjs
    npm run lint
    npm run typecheck
    if ! git diff --quiet "$BASE_SHA" "$HEAD_SHA" -- ci/test-cases.json; then
      python3 ci/inventory.py --list
    fi
    echo "Record feature-specific checks and review. The PR runs the selected integration suite."
    ;;
  *)
    acquire_application_lock
    verify_candidate
    cache=$(git rev-parse --git-path darwindex-full.json)
    environment=$(python3 ci/local_report.py --environment)
    if "$reuse" && [[ -z ${EVIDENCE_DIR:-} ]] && python3 ci/local_report.py "$cache" "$environment"; then
      verify_candidate
      echo "Reused full report: $cache"
      exit 0
    fi
    # Invalidate before starting, so a failed retry cannot resurrect an older pass.
    verify_candidate
    rm -f -- "$cache"
    if [[ -z ${EVIDENCE_DIR:-} ]]; then
      scratch=$(mktemp -d)
      export EVIDENCE_DIR="$scratch/evidence"
    fi
    DARWINDEX_APPLICATION_LOCK="$application_lock" bash ci/application.sh application
    if [[ $(python3 ci/local_report.py --environment) != "$environment" ]]; then
      echo "Verification environment changed. Restart verification." >&2
      exit 1
    fi
    verify_candidate
    python3 ci/local_report.py "$cache" "$environment" "$EVIDENCE_DIR/report.json"
    echo "Full application report: $cache"
    ;;
esac
verify_candidate
