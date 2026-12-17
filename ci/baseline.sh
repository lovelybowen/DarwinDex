#!/usr/bin/env bash
set -euo pipefail

# Temporary, pinned Linux x64 tools. No writes to the checkout.
tools=$(mktemp -d)
trap 'rm -rf "$tools"' EXIT
install_tool() {
  local name=$1 url=$2 sha=$3 member=$4
  local archive="$tools/$name.tgz"
  local cache="${XDG_CACHE_HOME:-$HOME/.cache}/darwindex/verification"
  if [[ -z "${GITHUB_ACTIONS:-}" && -f "$cache/$sha" ]] &&
     cp -- "$cache/$sha" "$archive" && echo "$sha  $archive" | sha256sum --check -; then
    echo "Using verified local $name archive"
  else
    curl --proto '=https' --proto-redir '=https' -fsSL --retry 3 --speed-limit 1024 --speed-time 30 "$url" -o "$archive"
    echo "$sha  $archive" | sha256sum --check -
    if [[ -z "${GITHUB_ACTIONS:-}" ]]; then
      (mkdir -p "$cache" && cp -- "$archive" "$cache/$sha.$BASHPID.tmp" &&
        mv -T "$cache/$sha.$BASHPID.tmp" "$cache/$sha") || echo "Could not cache $name" >&2
    fi
  fi
  tar -xzf "$archive" -C "$tools" "$member"
}

install_tool actionlint \
  https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_linux_amd64.tar.gz \
  8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8 actionlint
install_tool gitleaks \
  https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz \
  551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb gitleaks
install_tool designmd \
  https://registry.npmjs.org/@google/design.md/-/design.md-0.4.0.tgz \
  c23ee409c6f9997a972e8e14215fe03fb17b1786435a8d4a8e93ca4e9f06f2ca package/dist
python3 -m pip install --disable-pip-version-check --only-binary=:all: \
  --require-hashes --target "$tools/python" -r ci/requirements.txt
export PYTHONPATH="$tools/python"

"$tools/gitleaks" git --redact --no-banner --log-opts="$BASE_SHA..$HEAD_SHA"
# The default --check output includes source lines. Keep file and line only.
git -c color.ui=false diff --check "$BASE_SHA...$HEAD_SHA" | sed -nE 's/^([^+-].*:[0-9]+:).*/\1 whitespace error/p'
"$tools/actionlint"
node "$tools/package/dist/index.js" lint DESIGN.md
python3 ci/repository.py baseline
python3 -m unittest discover -s ci -v 2>&1 | tee "$tools/tests.log"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  sed -nE 's/^Ran ([0-9]+) tests? in .*/baseline_tests=\1/p' "$tools/tests.log" >> "$GITHUB_OUTPUT"
fi
