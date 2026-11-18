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

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { argv, exit, stdout } from "node:process";
import { pathToFileURL } from "node:url";

import { createProjectGraphAsync } from "@nx/devkit";

type ContainerConfigurations = Record<string, { tags?: string[] } | undefined>;

interface ProjectJson {
  name?: string;
  targets?: {
    container?: { configurations?: ContainerConfigurations };
  };
}

const PROJECT_DIRS = ["apps", "libs"];
const SKIPPED_DIRS = new Set(["node_modules", "dist", "build", "coverage"]);

/**
 * Returns the container target's configurations as declared in the project's
 * project.json, or undefined if no project.json names the project or none
 * declares a container target.
 */
function readDeclaredContainerConfigurations(
  projectName: string,
  dir: string,
): ContainerConfigurations | undefined {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return undefined;
  }
  for (const entry of entries) {
    if (entry.isFile() && entry.name === "project.json") {
      const project: ProjectJson = JSON.parse(
        readFileSync(join(dir, entry.name), "utf8"),
      );
      if (project.name === projectName) {
        return project.targets?.container?.configurations;
      }
    }
  }
  for (const entry of entries) {
    if (
      entry.isDirectory() &&
      !entry.name.startsWith(".") &&
      !SKIPPED_DIRS.has(entry.name)
    ) {
      const found = readDeclaredContainerConfigurations(
        projectName,
        join(dir, entry.name),
      );
      if (found) return found;
    }
  }
  return undefined;
}

/**
 * Returns the container target's configurations from the Nx project graph,
 * which also covers targets that plugins infer.
 */
async function readGraphContainerConfigurations(
  projectName: string,
): Promise<ContainerConfigurations> {
  const graph = await createProjectGraphAsync({ exitOnError: false });
  const node = graph.nodes[projectName];
  if (!node) {
    throw new Error(`Unknown Nx project: ${projectName}`);
  }
  return node.data.targets?.["container"]?.configurations ?? {};
}

/**
 * Resolves the Artifact Registry path (no tag) for an Nx project's `container`
 * target, preferring the `staging` configuration and falling back to `demo`.
 * Single source of truth shared between `.github/workflows/build-images.yml`
 * and `tools/deploy.mts`.
 *
 * Reads the target from the project's project.json when it is declared there,
 * and builds the Nx project graph only when it isn't. Building the graph loads
 * every Nx plugin and took about a minute on a 2 vCPU CI runner.
 */
export async function getImageRef(projectName: string): Promise<string> {
  const configs =
    PROJECT_DIRS.map((dir) =>
      readDeclaredContainerConfigurations(projectName, dir),
    ).find((found) => found !== undefined) ??
    (await readGraphContainerConfigurations(projectName));
  const tag: string | undefined =
    configs["staging"]?.tags?.[0] ?? configs["demo"]?.tags?.[0];
  if (!tag) {
    throw new Error(`No staging/demo container tag found for ${projectName}`);
  }
  return tag.slice(0, tag.lastIndexOf(":"));
}

// CLI entry point: `tsx tools/get-image-ref.mts <nx-project>`
// createProjectGraphAsync may spawn the Nx daemon, which keeps an open socket
// and prevents Node from exiting on its own — call exit() explicitly.
if (import.meta.url === pathToFileURL(argv[1]).href) {
  const project = argv[2];
  if (!project) {
    console.error("Usage: get-image-ref.mts <nx-project>");
    exit(1);
  }
  stdout.write(`${await getImageRef(project)}\n`);
  exit(0);
}
