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

import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createPrismaTargets, isPrismaProject } from "./prisma-targets";

describe("isPrismaProject", () => {
  let projectDir: string;

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), "prisma-project-"));
  });

  afterEach(() => {
    rmSync(projectDir, { recursive: true, force: true });
  });

  it("is true when prisma.config.ts and compose.yml both exist", () => {
    writeFileSync(join(projectDir, "prisma.config.ts"), "");
    writeFileSync(join(projectDir, "compose.yml"), "");

    expect(isPrismaProject(projectDir)).toBe(true);
  });

  it.each(["prisma.config.ts", "compose.yml"])(
    "is false when only %s exists",
    (file) => {
      writeFileSync(join(projectDir, file), "");

      expect(isPrismaProject(projectDir)).toBe(false);
    },
  );
});

describe("createPrismaTargets", () => {
  it("returns local-dbs, prisma-generate, and a prefixed target per SOPS command", () => {
    const targets = createPrismaTargets();

    expect(Object.keys(targets).sort()).toEqual([
      "local-dbs",
      "prisma-generate",
      "requires-sops-env:prisma-format",
      "requires-sops-env:prisma-migrate",
      "requires-sops-env:prisma-pull",
      "requires-sops-env:prisma-push",
      "requires-sops-env:prisma-reset",
      "requires-sops-env:prisma-studio",
    ]);
    expect(targets["requires-sops-env:prisma-migrate"]).toMatchObject({
      dependsOn: ["local-dbs"],
      options: { command: "prisma migrate dev" },
    });
    expect(targets["requires-sops-env:prisma-studio"].dependsOn).toEqual([
      "local-dbs",
    ]);
    expect(targets["requires-sops-env:prisma-format"].dependsOn).toBe(
      undefined,
    );
  });
});
