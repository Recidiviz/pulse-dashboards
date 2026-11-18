#!/bin/bash
# Prints the hash that names a node-deps runner AMI, run from the repo root. It
# covers every file that decides what yarn install produces, so a checkout
# whose hash matches an image's DEPS_HASH can use that image's node_modules
# as they are. With --list, prints those files instead.
#
# Adding a file here also means adding it to the push paths in
# .github/workflows/rebuild-node-deps-amis.yml.
set -euo pipefail

INPUTS=(
  .nvmrc
  package.json
  apps/@meetings/app/package.json
  yarn.lock
  .yarnrc.yml
)

if [[ "${1:-}" == "--list" ]]; then
  printf '%s\n' "${INPUTS[@]}"
  exit 0
fi

cat "${INPUTS[@]}" | sha256sum | cut -c1-16
