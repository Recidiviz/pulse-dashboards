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

/**
 * Applies the Opportunities backend stack with every image pointed at the plan's commit,
 * limited to the target module when one is given.
 */
async function applyOppsBackendStack(
  plan: ReleasePlan,
  targetModule?: string,
): Promise<void> {
  const { env, currentRevision } = plan;
  const targetArgs = targetModule ? [`-target=${targetModule}`] : [];
  const versionVars = [
    "server_container_version",
    "migrate_db_container_version",
    "import_job_container_version",
    "seed_job_container_version",
    "program_catalog_job_container_version",
  ].flatMap((name) => ["-var", `${name}=${currentRevision}`]);

  await $`yarn atmos:apply apps/jii -s recidiviz-jii-${env}--jii -- -auto-approve \
        ${targetArgs} ${versionVars}`.pipe(process.stdout);
}

/** Points the migrate job at the plan's image without touching the server. */
async function updateOppsMigrateJob(plan: ReleasePlan): Promise<void> {
  await applyOppsBackendStack(plan, "module.migrate_db_job");
}

/** Runs the migrate job and waits for it to finish, so a failed migration throws. */
async function runOppsMigrations(plan: ReleasePlan): Promise<void> {
  await $`gcloud run jobs execute jii-migrate-db --project ${jiiProject(plan.env)} \
        --region us-central1 --wait`.pipe(process.stdout);
}

/** Deploy the Opportunities (JII) backend server via atmos, running migrations first. */
export const oppsBackend: ServiceDefinition = {
  displayName: "Opportunities Backend Services",
  environments: ["staging", "production"],
  exclusiveGroup: "opps-backend",
  pamProjects: (env) => [jiiProject(env)],
  requiredImages: () => ["@jii/server", "@jii/import"],
  async deploy(plan) {
    // Point the migrate job at the new image without touching the server
    await updateOppsMigrateJob(plan);

    // Migrate before the server deploys, since the new server's queries need the new columns
    await runOppsMigrations(plan);

    // Deploy the server infrastructure changes for the applicable environment
    await applyOppsBackendStack(plan);
  },
};

/**
 * Deploy the Opportunities (JII) backend server via atmos, running migrations after it. For
 * destructive migrations (like removing an enum value) that the running server would break on.
 */
export const oppsBackendMigrateAfter: ServiceDefinition = {
  displayName: "Opportunities Backend Services (migrate after deploy)",
  environments: ["staging", "production"],
  defaultChecked: [],
  exclusiveGroup: "opps-backend",
  pamProjects: (env) => [jiiProject(env)],
  requiredImages: () => ["@jii/server", "@jii/import"],
  async deploy(plan) {
    // Deploy the server first, since it no longer depends on what the migration removes
    await applyOppsBackendStack(plan);

    // Migrate once the old server is gone, so nothing running breaks on the change
    await runOppsMigrations(plan);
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
