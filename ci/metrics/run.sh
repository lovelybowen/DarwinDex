#!/usr/bin/env bash
set -euo pipefail
report=$(mktemp)
trap 'rm -f -- "$report"' EXIT
DARWINDEX_NIGHTLY_REPORT="$report" node_modules/.bin/playwright test -c ci/metrics/playwright.config.ts
python3 ci/inventory.py "$report"
