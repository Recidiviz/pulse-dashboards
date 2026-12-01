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

import type { Octokit } from "@octokit/rest";

const previewDeployEnvs = [
  "preview (staff frontend only)",
  "preview (Opportunities frontend only)",
] as const;
export const isPreviewDeployEnv = (env: DeployEnv): env is PreviewDeployEnv =>
  previewDeployEnvs.includes(env as PreviewDeployEnv);

export type PreviewDeployEnv = (typeof previewDeployEnvs)[number];

export type DeployEnv = PreviewDeployEnv | "staging" | "demo" | "production";

/**
 * A single deployable service, described declaratively. The deploy script derives the
 * selection prompt, Docker-image verification, env gating, and the build/deploy phases from
 * these objects — adding a service is just defining one of these and adding it as a key in the
 * `services` registry (see `services/index.mts`).
 *
 * Everything a phase needs about the deploy (env, revision, version) rides on the
 * {@link ReleasePlan}; most services shell out to atmos/nx and never touch Octokit/Slack.
 * `deploy` gets the shared Octokit client too, for services that deploy by triggering a
 * GitHub Action instead (e.g. dispatching a workflow_dispatch).
 */

/** Names for sets of services where only one can be deployed at a time; see {@link ServiceDefinition.exclusiveGroup}. */
export type ExclusiveGroup = "opps-backend";

export interface ServiceDefinition {
  /** Shown in the selection prompt and sent to slack on success. */
  displayName: string;
  /** Envs where this service can deploy AND is offered in the prompt. */
  environments: DeployEnv[];
  /** Envs where the prompt pre-checks it. Defaults to {@link environments} when omitted. */
  defaultChecked?: DeployEnv[];
  /** Services that share a group are alternatives, so the prompt allows selecting only one. */
  exclusiveGroup?: ExclusiveGroup;
  /** Backend Docker images that must exist before deploying (built in GitHub Actions). */
  requiredImages?: (env: DeployEnv) => string[];
  /**
   * EVERY GCP project this service's deploy writes to in the given env, so `deploy.mts` can
   * request a just-in-time PAM deploy-app grant on each before deploying. Omit for services that
   * need no elevation (e.g. data-only fixture loads).
   *
   * Start from the atmos stack `project_id` / `.firebaserc` alias, then add any project a stack
   * reaches into from there. The common case: a `postgres-bq-data-transfer` stack with a
   * `destination_project_id` creates a DTS config in the data-platform project
   * ({@link dataPlatformProject}), which needs its own grant. A project missing from this list
   * shows up as `Permission '...' denied on resource 'projects/<other-project-number>/...'`
   * partway through an apply, after the dashboard-project half has already succeeded.
   */
  pamProjects?: (env: DeployEnv) => string[];
  /** One-time build phase, run OUTSIDE the retry loop. Omit when there's nothing to build. */
  build?: (plan: ReleasePlan) => Promise<void>;
  /** Deploy commands, run INSIDE the retry loop. */
  deploy: (plan: ReleasePlan, octokit: Octokit) => Promise<void>;
}

/** The keys (from the `services` registry) of the services the user selected to deploy. */
export type SelectedServices = Set<string>;

/**
 * Read-only release/version decision, computed ONCE by {@link preparePlan} before any
 * deploy runs. Every deployable variant carries `currentRevision` (the commit being shipped);
 * the rest are the fields that env actually uses, so illegal states (e.g. reading `isCpDeploy`
 * on a staging deploy) are unrepresentable.
 *
 * This is the seam the upcoming RC reintroduction extends — e.g. a staging RC variant and
 * an RC-promotion path on the production variant.
 */
export type ReleasePlan =
  | {
      env: "demo";
      currentRevision: string; // git rev-parse --short=12 HEAD
      nextVersion: "deploy-candidate";
      shippedCommitMessages: string[]; // always [] — demo doesn't correspond to a real release
    }
  | {
      env: "staging";
      currentRevision: string;
      nextVersion: "deploy-candidate"; // staging never computes a real version
      deployingLatestMain: boolean; // was the deployed commit the tip of main?
      shippedCommitMessages: string[]; // [] when deployingLatestMain is false
    }
  | {
      // Re-deploy of a commit that is ALREADY released (e.g. deploying services that were
      // skipped on the first pass). No version is computed and nothing is tagged/published —
      // the deploy runs against the existing release version.
      env: "production";
      isRedeploy: true;
      currentRevision: string;
      nextVersion: string; // the existing release tag on this commit (drives service version labels)
      shippedCommitMessages: string[]; // always [] — nothing new shipped in a redeploy
    }
  | {
      env: "production";
      isRedeploy: false;
      currentRevision: string;
      isCpDeploy: boolean; // drives version math AND whether a release branch is cut
      nextVersion: string; // cherry-pick ⇒ patch bump; else ⇒ minor bump
      releaseNotes: string; // generated/edited in prep (still holds the rc/<rev> placeholder)
      latestReleaseVersion: string;
      shippedCommitMessages: string[]; // commits between the nearest release tag and currentRevision
    };

/** Result of publishing a production release, handed to the Slack phase. */
export interface PublishedRelease {
  nextVersion: string;
  releaseUrl: string;
  releaseNotes: string; // final notes (rc/<rev> already replaced with nextVersion)
}
