#!/bin/bash
# Bakes Node, yarn, and this repo's installed npm dependencies into a runner
# AMI. node-yarn-nx-setup moves the results into each job's checkout, so jobs
# skip downloading Node and restoring or installing node_modules.
#
# Expects NODE_VERSION, ARCH (x64 or arm64), INPUTS_DIR (the files deps-hash.sh
# reads, at their repo paths), and NPM_REGISTRY_TOKEN (the StepSecurity
# registry token).
set -euo pipefail
: "${NODE_VERSION:?}" "${ARCH:?}" "${INPUTS_DIR:?}" "${NPM_REGISTRY_TOKEN:?}"

DEPS_DIR=/opt/pulse-node-deps
# The path runners check the repo out to. Installing there means anything a
# postinstall script records about its own location is still right in CI.
WORKSPACE=/home/runner/_work/pulse-dashboards/pulse-dashboards
# actions/setup-node uses a version from the hosted tool cache, with its
# <arch>.complete marker, instead of downloading it.
NODE_DIR=/opt/hostedtoolcache/node/$NODE_VERSION/$ARCH

# The RunsOn base image doesn't grow its root filesystem at boot (its agent does
# that for jobs, and the agent doesn't run here), so the volume the Packer
# template sets would otherwise go unused. growpart exits 1 when the partition
# already fills the disk.
root_part=$(findmnt -n -o SOURCE /)
root_disk=/dev/$(lsblk -no PKNAME "$root_part")
part_num=$(cat "/sys/class/block/$(basename "$root_part")/partition")
sudo growpart "$root_disk" "$part_num" || [[ $? -eq 1 ]]
case $(findmnt -n -o FSTYPE /) in
  ext4) sudo resize2fs "$root_part" ;;
  xfs) sudo xfs_growfs / ;;
esac
df -h /

TARBALL=node-v$NODE_VERSION-linux-$ARCH.tar.gz
DOWNLOAD_DIR=$(mktemp -d)
cd "$DOWNLOAD_DIR"
curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/$TARBALL"
curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" | grep " $TARBALL\$" | sha256sum -c -
sudo mkdir -p "$NODE_DIR"
sudo tar -xzf "$TARBALL" -C "$NODE_DIR" --strip-components=1
sudo touch "$NODE_DIR.complete"
sudo chown -R runner:runner /opt/hostedtoolcache/node
cd /
rm -rf "$DOWNLOAD_DIR"

sudo mkdir -p "$WORKSPACE" "$DEPS_DIR"
sudo cp -R "$INPUTS_DIR"/. "$WORKSPACE"/
sudo chown -R runner:runner /home/runner/_work "$DEPS_DIR"

# An EBS snapshot keeps every block ever written, including those of files
# deleted before it was taken. yarn's download cache and temporary files are
# about 9 GB that the image doesn't keep, so they go to memory instead.
SCRATCH=/mnt/yarn-scratch
sudo mkdir -p "$SCRATCH"
sudo mount -t tmpfs -o size=12G,mode=1777 tmpfs "$SCRATCH"
# The scratch space is memory, so the build instance needs room for it on top
# of yarn itself. If the kernel kills the install, say so in the build log.
report_oom() {
  local rc=$?
  if [[ $rc -ne 0 ]]; then
    sudo dmesg | grep -iE "out of memory|oom-kill|killed process" | tail -5 || true
  fi
  exit "$rc"
}
trap report_oom EXIT

# The registry token reaches yarn only through the environment of this one
# shell, so it is never written to disk or into the image.
sudo -u runner -H env \
  PATH="$NODE_DIR/bin:$PATH" \
  WORKSPACE="$WORKSPACE" \
  DEPS_DIR="$DEPS_DIR" \
  SCRATCH="$SCRATCH" \
  NPM_REGISTRY_TOKEN="$NPM_REGISTRY_TOKEN" \
  bash -euo pipefail <<'EOF'
cd "$WORKSPACE"
export TMPDIR="$SCRATCH/tmp"
mkdir -p "$TMPDIR"

export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# Caches the packageManager version of yarn in ~/.cache/node/corepack, where
# the job's corepack finds it. Corepack downloads it from registry.npmjs.org,
# since the StepSecurity registry doesn't serve the per-version endpoint
# corepack requests; package.json pins yarn by sha512.
corepack install

# The same settings node-yarn-nx-setup installs with, so the install state
# matches what its yarn install --immutable expects.
export YARN_NPM_REGISTRY_SERVER=https://registry.stepsecurity.io/javascript/
export YARN_NPM_ALWAYS_AUTH=true
export YARN_NPM_AUTH_TOKEN="$NPM_REGISTRY_TOKEN"
export YARN_ENABLE_GLOBAL_CACHE=false
export YARN_NM_MODE=hardlinks-local
export YARN_INSTALL_STATE_PATH=.yarn/ci-cache/install-state.gz
export YARN_ENABLE_PROGRESS_BARS=false
export HUSKY=0
export YARN_CACHE_FOLDER="$SCRATCH/cache"
corepack yarn install --immutable

.github/runner_images/node-deps/scripts/deps-hash.sh > "$DEPS_DIR/DEPS_HASH"
mv node_modules "$DEPS_DIR/node_modules"
if [[ -d apps/@meetings/app/node_modules ]]; then
  mv apps/@meetings/app/node_modules "$DEPS_DIR/meetings-app-node_modules"
fi
mv .yarn/ci-cache "$DEPS_DIR/yarn-ci-cache"
EOF

# The runner creates _work itself, and a leftover checkout would confuse
# actions/checkout.
sudo rm -rf /home/runner/_work "$INPUTS_DIR"
sudo umount "$SCRATCH"
echo "Baked dependencies for hash $(cat "$DEPS_DIR/DEPS_HASH"):"
sudo du -sh "$DEPS_DIR"/* "$NODE_DIR"
