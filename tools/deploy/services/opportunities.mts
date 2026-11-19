// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2026 Recidiviz, Inc.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
// =============================================================================

import { $ } from "zx";

import { getImageRef } from "../../get-image-ref.mts";
import { jiiProject } from "../config.mts";
import type { ReleasePlan, ServiceDefinition } from "../types.mts";

/** Deploy a `-m` message for the Opportunities frontend/storybook: just the commit on
 * non-prod, version + commit on production. */
function deployMessage(plan: ReleasePlan): string {
  return plan.env === "production"
    ? `Version ${plan.nextVersion} - Commit hash ${plan.currentRevision}`
    : `${plan.currentRevision}`;
}

/** Deploy the Opportunities (JII) backend server via atmos. */
export const oppsBackend: ServiceDefinition = {
  displayName: "Opportunities Backend Services",
  environments: ["staging", "production"],
  pamProjects: (env) => [jiiProject(env)],
  requiredImages: () => ["@jii/server", "@jii/import"],
  async deploy(plan) {
    const { env, currentRevision } = plan;
    // Deploy the server infrastructure changes for the applicable environment
    await $`yarn atmos:apply apps/jii -s recidiviz-jii-${env}--jii -- -auto-approve \
          -var server_container_version=${currentRevision} \
          -var migrate_db_container_version=${currentRevision} \
          -var import_job_container_version=${currentRevision} \
          -var seed_job_container_version=${currentRevision} \
          -var program_catalog_job_container_version=${currentRevision}`.pipe(
      process.stdout,
    );
  },
};

/** Build and deploy the Opportunities frontend. */
export const oppsFrontend: ServiceDefinition = {
  displayName: "Opportunities Frontend",
  environments: ["staging", "production"],
  pamProjects: (env) => [jiiProject(env)],
  async deploy(plan) {
    // deploy target includes a build step by default in its dependency graph
    await $`nx deploy jii --configuration ${plan.env} -m "${deployMessage(plan)}"`.pipe(
      process.stdout,
    );
  },
};

/**
 * Build and deploy the Opportunities demo frontend (in staging only).
 * This is NOT a separate environment in the Opportunities infra.
 */
export const oppsDemoFrontend: ServiceDefinition = {
  displayName: "Opportunities Demo Frontend",
  environments: ["staging"],
  pamProjects: (env) => [jiiProject(env)],
  async deploy(plan) {
    // deploy target includes a build step by default in its dependency graph
    await $`nx deploy jii --configuration demo -m "${deployMessage(plan)}"`.pipe(
      process.stdout,
    );
  },
};

/** Deploy the Opportunities Storybook (the deploy target includes the build). */
export const oppsStorybook: ServiceDefinition = {
  displayName: "Opportunities Storybook",
  environments: ["staging", "production"],
  pamProjects: (env) => [jiiProject(env)],
  async deploy(plan) {
    // deploy target includes build
    await $`nx deploy @jii/storybook --configuration ${plan.env} -m "${deployMessage(plan)}"`.pipe(
      process.stdout,
    );
  },
};

/** Returns whether the jii-proxy-server image tagged with revision is in the registry. */
async function proxyImageExists(revision: string): Promise<boolean> {
  const image = await getImageRef("jii-proxy-server");
  const result =
    await $`gcloud artifacts docker images list ${image} --quiet --include-tags --filter=tags:${revision} --format=json`;
  return JSON.parse(result.stdout).length > 0;
}

/**
 * Deploy the Opportunities proxy server (nginx in front of opportunities.app) via atmos.
 * Off by default since it rarely changes. Both environments run images from the staging registry.
 */
export const oppsProxyServer: ServiceDefinition = {
  displayName: "Opportunities Proxy Server",
  environments: ["staging", "production"],
  defaultChecked: [],
  pamProjects: (env) => [jiiProject(env)],
  // Staging builds the image if this commit doesn't have one yet.
  async build(plan) {
    const { env, currentRevision } = plan;
    if (env !== "staging" || (await proxyImageExists(currentRevision))) return;
    await $`COMMIT_SHA=${currentRevision} nx container jii-proxy-server -c staging`.pipe(
      process.stdout,
    );
  },
  async deploy(plan) {
    const { env, currentRevision } = plan;
    // Production only runs images staging has already deployed.
    if (env === "production" && !(await proxyImageExists(currentRevision))) {
      throw new Error(
        `No jii-proxy-server image for ${currentRevision}. Deploy Opportunities Proxy Server to staging at this commit first.`,
      );
    }
    // Use the commit SHA as the tag - Cloud Run only picks up a new image when the tag changes.
    await $`yarn atmos:apply apps/jii-proxy -s recidiviz-jii-${env}--jii-proxy-server -- -auto-approve \
          -var server_version=${currentRevision}`.pipe(process.stdout);
  },
};
