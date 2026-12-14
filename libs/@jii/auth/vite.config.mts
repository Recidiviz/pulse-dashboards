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

import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: "../../node_modules/.vite/libs/auth0-jii",

  plugins: [tsconfigPaths({ projectDiscovery: "lazy" })],

  test: {
    passWithNoTests: true,
    // name should resolve name collision in vitest workspaces, which uses folder name by default
    name: "@jii/auth",
    globals: true,
    environment: "node",
    setupFiles: ["src/setupTests.ts"],
    globalSetup: ["src/setupTestsGlobal.ts"],
    include: ["src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    reporters: ["default"],
    mockReset: true,
    coverage: {
      reportsDirectory: "../../coverage/libs/auth0-jii",
      provider: "v8",
    },
  },
}));
