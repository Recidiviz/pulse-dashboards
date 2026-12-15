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

import { workspaceRoot } from "@nx/devkit";
import { nxCopyAssetsPlugin } from "@nx/vite/plugins/nx-copy-assets.plugin";
import { join } from "path";
import { defineConfig, loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => ({
  root: __dirname,
  cacheDir: "../../../node_modules/.vite/apps/@jii/import",
  plugins: [
    tsconfigPaths({ projectDiscovery: "lazy" }),
    nxCopyAssetsPlugin(["*.md"]),
  ],
  test: {
    restoreMocks: true,
    mockReset: true,
    unstubEnvs: true,
    globalSetup: ["src/setupTestsGlobal.ts"],
    setupFiles: ["src/setupTests.ts"],
    passWithNoTests: true,
    // needed to prevent stateful DB tests from clobbering each other
    fileParallelism: false,
    name: "@jii/import",
    globals: true,
    environment: "jsdom",
    include: ["src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    reporters: ["default"],
    coverage: {
      reportsDirectory: "../../../coverage/apps/@jii/import",
      provider: "v8" as const,
    },
    env:
      mode === "test"
        ? loadEnv(mode, join(workspaceRoot, "apps/@jii/import"), "")
        : undefined,
  },
}));
