#!/bin/bash
# Prints the hash that names a node-deps runner AMI, run from the repo root. It
# covers every file that decides what yarn install produces, so a checkout
# whose hash matches an image's DEPS_HASH can use that image's node_modules
# as they are, plus the image definition, so changing it builds new images.
# With --list, prints those files instead.
#
# Adding a file here also means adding it to the push paths in
# .github/workflows/rebuild-node-deps-amis.yml and the runner_deps filter in
# .github/workflows/build.yml.
set -euo pipefail

# With no Yarn patches the glob expands to nothing, so the hash is the same as
# before patches were included. The C locale keeps the glob's order, and so
# the hash, the same on every machine.
shopt -s nullglob
export LC_ALL=C

INPUTS=(
  .nvmrc
  package.json
  apps/@meetings/app/package.json
  yarn.lock
  .yarnrc.yml
  .yarn/patches/*.patch
  .github/runner_images/node-deps/templates/node-deps.pkr.hcl
  .github/runner_images/node-deps/scripts/provision.sh
  .github/runner_images/node-deps/scripts/user_data.sh
)

if [[ "${1:-}" == "--list" ]]; then
  printf '%s\n' "${INPUTS[@]}"
  exit 0
fi

cat "${INPUTS[@]}" | sha256sum | cut -c1-16
