// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import {
  createNodesFromFiles,
  CreateNodesResult,
  CreateNodesV2,
  logger,
  ProjectConfiguration,
} from "@nx/devkit";
import { readFileSync } from "fs";
import { CreateNodesContextV2 } from "nx/src/project-graph/plugins/public-api";
import { dirname, join } from "path";

import {
  createPrismaTargets,
  isPrismaProject,
} from "./inference/prisma-targets";
import { createSopsEnvDelegateTargets } from "./inference/sops-env";

function readProjectJson(
  projectFilePath: string,
  workspaceRoot: string,
): ProjectConfiguration | undefined {
  try {
    return JSON.parse(
      readFileSync(join(workspaceRoot, projectFilePath), "utf-8"),
    );
  } catch (e) {
    logger.error(
      `Failed to parse project.json at path ${projectFilePath}: ${e}`,
    );
    return undefined;
  }
}

/**
 * Defines the custom default tasks to be registered for a given project
 */
async function createNodesInternal(
  projectFilePath: string,
  context: CreateNodesContextV2,
): Promise<CreateNodesResult> {
  const projectRoot = dirname(projectFilePath);
  const projectJson = readProjectJson(projectFilePath, context.workspaceRoot);
  const prismaTargets = isPrismaProject(
    join(context.workspaceRoot, projectRoot),
  )
    ? createPrismaTargets()
    : {};

  return {
    projects: {
      [projectRoot]: {
        targets: {
          projectTags: {
            executor: "~repo:projectTags",
            cache: true,
          },
          ...prismaTargets,
          // Targets declared in project.json come last so they replace
          // inferred targets of the same name before SOPS wrapping.
          ...createSopsEnvDelegateTargets(
            { ...prismaTargets, ...projectJson?.targets },
            projectRoot,
            context.nxJsonConfiguration.targetDefaults ?? {},
          ),
        },
      },
    },
  };
}

// exporting this lets us register default tasks for projects whose contents match the provided glob
// (which in this case should be all of them)
export const createNodesV2: CreateNodesV2 = [
  "**/project.json",
  async (configFiles, options, context) => {
    return await createNodesFromFiles(
      (configFile) => createNodesInternal(configFile, context),
      configFiles,
      options,
      context,
    );
  },
];

export { loadEnvFilesForTask } from "./executors/utils";
