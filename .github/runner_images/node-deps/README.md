# node-deps runner AMIs

These are RunsOn runner images with this repo's npm dependencies already installed. A job that runs on one skips downloading Node, restoring the `node_modules` and yarn caches, and nearly all of `yarn install`. The layout follows recidiviz-data's `.github/runner_images`.

Each image is the RunsOn StepSecurity Ubuntu 24 image plus:

- **Node** at the `.nvmrc` version, in `/opt/hostedtoolcache`, where `actions/setup-node` finds it without downloading.
- **yarn** at the `packageManager` version, in corepack's cache.
- **Dependencies** at `/opt/pulse-node-deps`: `node_modules` (including `apps/@meetings/app`), yarn's install state, and `DEPS_HASH`. yarn's download cache isn't included. During the build it lives in memory, along with yarn's temporary files, because an EBS snapshot keeps every block ever written, including deleted ones.

## How a job uses it

1. A job opts in with the `image=node-deps-arm64` or `image=node-deps-x64` label. `.github/runs-on.yml` resolves those to the newest `<arch>-pulse-node-deps-<timestamp>-<hash>` AMI.
2. `node-yarn-nx-setup` sees `/opt/pulse-node-deps/DEPS_HASH`, moves the dependencies into the checkout, and skips its `actions/cache` restores. The move is a rename on the same disk, so it takes no time.
3. When the checkout's `deps-hash.sh` matches `DEPS_HASH`, setup skips `yarn install`, since `node_modules` came from identical inputs. Running it anyway took about a minute on a fresh runner, because it reads every cache archive and `node_modules` file, and the first read of each block comes from the EBS snapshot. When a PR changes dependencies, setup restores yarn's download cache from `actions/cache`, and `yarn install` fetches and links only the difference.

On a runner without the image, `node-yarn-nx-setup` falls back to the `actions/cache` path.

## Building

`.github/workflows/rebuild-node-deps-amis.yml` builds both architectures:

- on pushes to main that change a file `scripts/deps-hash.sh --list` prints, unless images for that hash already exist;
- every Monday, to pick up RunsOn's newest base image;
- on manual dispatch.

It assumes the `AWS_PACKER_ROLE_ARN` role through GitHub OIDC, with the permissions listed in recidiviz-data's runner_images README, and installs from the StepSecurity npm registry with `STEPSECURITY_NPM_TOKEN`. The token reaches yarn only as an environment variable during the build, so the AMI contains no credentials. Packer builds in the workflow's `REGION` (us-west-2) and copies each AMI under the same name to every other region in its `RUNS_ON_REGIONS`, since RunsOn stacks in both us-east-2 and us-west-2 launch our jobs; add a region there if another stack appears. The workflow keeps the newest four images per architecture in each region.

To build by hand with AWS credentials for the RunsOn account:

```bash
mkdir -p /tmp/deps-inputs
tar -cf - $(.github/runner_images/node-deps/scripts/deps-hash.sh --list) \
  .github/runner_images/node-deps/scripts/deps-hash.sh | tar -xf - -C /tmp/deps-inputs
cd .github/runner_images/node-deps/templates
packer init node-deps.pkr.hcl
PKR_VAR_npm_registry_token=... packer build \
  -var "subnet_id=$SUBNET_ID" \
  -var "deps_hash=$(cd ../../../.. && .github/runner_images/node-deps/scripts/deps-hash.sh)" \
  -var "node_version=$(cat ../../../../.nvmrc)" \
  -var "deps_inputs_dir=/tmp/deps-inputs" \
  node-deps.pkr.hcl
```

## Changing what's baked in

- **New input to `yarn install`** (another workspace's `package.json`, a patch file): add it to `INPUTS` in `scripts/deps-hash.sh` and to the workflow's `push.paths`.
- **Install settings:** keep the `YARN_*` variables in `scripts/provision.sh` in step with the Yarn install step in `node-yarn-nx-setup`. If they differ, yarn rebuilds `node_modules` instead of reusing it.
