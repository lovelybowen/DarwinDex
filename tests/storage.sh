#!/usr/bin/env bash
set -euo pipefail
docker run --rm --detach --name darwindex-t01-storage -p 127.0.0.1:56323:9000 \
  -e RUSTFS_ACCESS_KEY=local-only -e RUSTFS_SECRET_KEY=local-only-darwindex \
  ghcr.io/rustfs/rustfs@sha256:69bd3c4d8d79b74723bfd68c9fbd9085155d4d4b44a5a136d87502f3075cc68c
curl --retry 15 --retry-connrefused --retry-delay 1 --retry-all-errors -fsS http://127.0.0.1:56323/health
