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

import { TargetConfiguration } from "@nx/devkit";
import { existsSync } from "fs";
import { join } from "path";

import { SOPS_ENV_PREFIX } from "./sops-env";

const LOCAL_DBS_TARGET = "local-dbs";

/**
 * Returns whether projectDir holds the prisma.config.ts and compose.yml that
 * the inferred Prisma targets run against.
 */
export function isPrismaProject(projectDir: string): boolean {
  return (
    existsSync(join(projectDir, "prisma.config.ts")) &&
    existsSync(join(projectDir, "compose.yml"))
  );
}

/**
 * Prisma CLI commands that run with the project's SOPS env loaded, keyed by
 * unprefixed target name.
 */
const SOPS_PRISMA_COMMANDS: Record<
  string,
  { command: string; needsLocalDbs?: boolean }
> = {
  "prisma-format": { command: "prisma format" },
  "prisma-migrate": { command: "prisma migrate dev", needsLocalDbs: true },
  "prisma-pull": { command: "prisma db pull", needsLocalDbs: true },
  "prisma-push": { command: "prisma db push", needsLocalDbs: true },
  "prisma-reset": { command: "prisma migrate reset", needsLocalDbs: true },
  "prisma-studio": { command: "prisma studio", needsLocalDbs: true },
};

function prismaCommandTarget(
  command: string,
  extra: Partial<TargetConfiguration> = {},
): TargetConfiguration {
  return {
    executor: "nx:run-commands",
    ...extra,
    options: { command, cwd: "{projectRoot}" },
    configurations: { dev: {}, test: {} },
    defaultConfiguration: "dev",
  };
}

/**
 * Returns the local-dbs, prisma-generate, and requires-sops-env:prisma-*
 * targets for a project that passes isPrismaProject.
 *
 * The prisma-* targets come back with their prefix only, so the caller has to
 * pass them through createSopsEnvDelegateTargets to get runnable targets.
 */
export function createPrismaTargets(): Record<string, TargetConfiguration> {
  const sopsTargets = Object.fromEntries(
    Object.entries(SOPS_PRISMA_COMMANDS).map(
      ([name, { command, needsLocalDbs }]) => [
        `${SOPS_ENV_PREFIX}${name}`,
        prismaCommandTarget(
          command,
          needsLocalDbs ? { dependsOn: [LOCAL_DBS_TARGET] } : {},
        ),
      ],
    ),
  );

  return {
    [LOCAL_DBS_TARGET]: {
      executor: "nx:run-commands",
      options: { cwd: "{projectRoot}" },
      configurations: {
        dev: { command: "docker compose up --remove-orphans --wait" },
        ci: { command: "echo 'No docker for CI'" },
        test: { command: "echo 'No docker for CI'" },
      },
      defaultConfiguration: "dev",
    },
    "prisma-generate": prismaCommandTarget("prisma generate", {
      inputs: ["{projectRoot}/prisma/**/*", "{projectRoot}/prisma.config.ts"],
    }),
    ...sopsTargets,
  };
}
