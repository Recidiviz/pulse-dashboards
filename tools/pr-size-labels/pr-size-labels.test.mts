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

import { describe, expect, it } from "vitest";

import {
  classifyPath,
  labelsToSync,
  moduleForPath,
  modulesBucket,
  scorePrFiles,
  sizeBucket,
} from "./pr-size-labels.mts";

describe("classifyPath", () => {
  it.each([
    ["apps/staff/src/core/Header.tsx", "code"],
    ["libs/@jii/trpc/src/router.ts", "code"],
    ["apps/@reentry/backend/app/main.py", "code"],
    ["apps/staff/src/core/Header.test.tsx", "test"],
    ["libs/datatypes/src/config.spec.ts", "test"],
    ["apps/staff/src/core/__tests__/Header.tsx", "test"],
    ["apps/@reentry/backend/tests/test_routes.py", "test"],
    ["yarn.lock", "excluded"],
    ["apps/@reentry/backend/uv.lock", "excluded"],
    ["apps/staff/tools/fixtures/opportunities/US_XX.ts", "excluded"],
    ["libs/datatypes/src/config/ActionStrategy/fixture.ts", "excluded"],
    ["apps/staff/src/core/__snapshots__/Header.test.tsx.snap", "excluded"],
    ["libs/@reentry/openapi-types/src/recidiviz-schema.d.ts", "excluded"],
    ["libs/@meetings/eval/golden-dataset/truth/case-01.json", "excluded"],
    ["apps/staff/src/assets/logo.svg", "excluded"],
  ])("classifies %s as %s", (path, kind) => {
    expect(classifyPath(path)).toBe(kind);
  });
});

describe("moduleForPath", () => {
  it.each([
    ["apps/staff/src/core/Header.tsx", "apps/staff"],
    ["libs/datatypes/src/index.ts", "libs/datatypes"],
    ["apps/@jii/server/src/index.ts", "@jii"],
    ["libs/@jii/trpc/src/router.ts", "@jii"],
    [".github/workflows/build.yml", ".github"],
    ["tools/deploy/deploy.mts", "tools"],
    ["apps/README.md", "apps"],
    ["package.json", "(repo root)"],
  ])("puts %s in %s", (path, module) => {
    expect(moduleForPath(path)).toBe(module);
  });
});

describe("scorePrFiles", () => {
  it("weights tests at half and skips excluded files", () => {
    expect(
      scorePrFiles([
        { path: "apps/staff/src/core/Header.tsx", linesChanged: 8 },
        { path: "apps/staff/src/core/Header.test.tsx", linesChanged: 10 },
        {
          path: "apps/staff/tools/fixtures/opportunities/US_XX.ts",
          linesChanged: 300,
        },
        { path: "yarn.lock", linesChanged: 160 },
      ]),
    ).toEqual({ size: 13, modules: ["apps/staff"] });
  });

  it("counts a scoped product once across apps and libs", () => {
    expect(
      scorePrFiles([
        { path: "apps/@jii/server/src/index.ts", linesChanged: 3 },
        { path: "libs/@jii/trpc/src/router.ts", linesChanged: 4 },
        { path: "libs/datatypes/src/index.ts", linesChanged: 1 },
      ]),
    ).toEqual({ size: 8, modules: ["@jii", "libs/datatypes"] });
  });

  it("touches no modules when every file is excluded", () => {
    expect(
      scorePrFiles([
        { path: "apps/staff/tools/fixtures/a.ts", linesChanged: 50 },
      ]),
    ).toEqual({ size: 0, modules: [] });
  });
});

describe("buckets", () => {
  it.each([
    [0, "XS"],
    [9, "XS"],
    [10, "S"],
    [49, "S"],
    [50, "M"],
    [249, "M"],
    [250, "L"],
    [999, "L"],
    [1000, "XL"],
  ])("puts size %i in %s", (size, bucket) => {
    expect(sizeBucket(size)).toBe(bucket);
  });

  it.each([
    [0, "0"],
    [1, "1"],
    [2, "2"],
    [3, "3-4"],
    [4, "3-4"],
    [5, "5+"],
  ])("puts %i modules in %s", (count, bucket) => {
    expect(modulesBucket(count)).toBe(bucket);
  });
});

describe("labelsToSync", () => {
  it("replaces stale size and modules labels and keeps other labels", () => {
    expect(
      labelsToSync(
        ["Type: Bug", "Size: M", "Modules: 1"],
        ["Size: S", "Modules: 1"],
      ),
    ).toEqual({ toAdd: ["Size: S"], toRemove: ["Size: M"] });
  });

  it("changes nothing when the labels are already right", () => {
    expect(
      labelsToSync(["Size: S", "Modules: 1"], ["Size: S", "Modules: 1"]),
    ).toEqual({ toAdd: [], toRemove: [] });
  });
});
