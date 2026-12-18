#!/usr/bin/env bash
acquire_application_lock() {
  local common path wait_started=
  common=$(git rev-parse --git-common-dir)
  path="$common/darwindex-application.lock"
  if [[ -n ${DARWINDEX_APPLICATION_LOCK:-} ]]; then
    [[ $DARWINDEX_APPLICATION_LOCK =~ ^[0-9]+$ && /dev/fd/$DARWINDEX_APPLICATION_LOCK -ef "$path" ]] ||
      { echo "Missing inherited application lock" >&2; return 1; }
    flock -n "$DARWINDEX_APPLICATION_LOCK"
    return
  fi
  exec {application_lock}>"$path"
  if ! flock -n "$application_lock"; then
    echo "Waiting for another local application check to finish"
    if [[ -n ${DARWINDEX_ISSUE:-} ]]; then
      wait_started=$(python3 ci/local_event.py lock_start) || echo "Could not record lock wait" >&2
    fi
    flock "$application_lock"
    if [[ -n $wait_started ]]; then
      python3 ci/local_event.py lock_end "$wait_started" || echo "Could not record lock duration" >&2
    fi
  fi
}

verify_candidate() {
  local changes
  changes=$(git status --porcelain) || return 1
  if [[ -n $changes || $(git rev-parse HEAD) != "$HEAD_SHA" ||
        ( -n ${BASE_SHA:-} && $(git rev-parse origin/master) != "$BASE_SHA" ) ]]; then
    echo "Commit, base or working tree changed. Restart verification." >&2
    return 1
  fi
}
