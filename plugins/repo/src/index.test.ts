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

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createNodesV2 } from ".";

const [, createNodes] = createNodesV2;
const projectRoot = "libs/db/prisma";

let workspaceRoot: string;

async function inferTargets(
  projectJson: object,
  { isPrisma = true }: { isPrisma?: boolean } = {},
) {
  const projectDir = join(workspaceRoot, projectRoot);
  mkdirSync(projectDir, { recursive: true });
  writeFileSync(join(projectDir, "project.json"), JSON.stringify(projectJson));
  if (isPrisma) {
    writeFileSync(join(projectDir, "prisma.config.ts"), "");
    writeFileSync(join(projectDir, "compose.yml"), "");
  }
  const [[, result]] = await createNodes(
    [`${projectRoot}/project.json`],
    {},
    { workspaceRoot, nxJsonConfiguration: {} },
  );
  return result.projects?.[projectRoot]?.targets ?? {};
}

beforeEach(() => {
  workspaceRoot = mkdtempSync(join(tmpdir(), "repo-plugin-"));
});

afterEach(() => {
  rmSync(workspaceRoot, { recursive: true, force: true });
});

describe("repo plugin", () => {
  it("infers no prisma targets for a project without prisma files", async () => {
    const targets = await inferTargets({}, { isPrisma: false });

    expect(Object.keys(targets)).toEqual(["projectTags"]);
  });

  it("adds a SOPS delegate for each inferred prisma command", async () => {
    const targets = await inferTargets({});

    expect(targets["prisma-migrate"]).toMatchObject({
      executor: "~repo:sopsDelegateExecutor",
      options: { prefixedTarget: "requires-sops-env:prisma-migrate" },
      configurations: { dev: {}, test: {} },
    });
  });

  it("wraps a prefixed target from project.json instead of the inferred one", async () => {
    const declared = {
      executor: "nx:run-commands",
      options: { command: "prisma studio --port 5556" },
    };
    const targets = await inferTargets({
      targets: { "requires-sops-env:prisma-studio": declared },
    });

    expect(targets["requires-sops-env:prisma-studio"]).toEqual(declared);
    expect(targets["prisma-studio"]).toEqual({
      executor: "~repo:sopsDelegateExecutor",
      continuous: undefined,
      options: { prefixedTarget: "requires-sops-env:prisma-studio" },
      configurations: {},
    });
  });
});
