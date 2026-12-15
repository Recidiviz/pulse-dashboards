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

/// <reference types='vitest' />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

const config = {
  root: __dirname,
  cacheDir:
    "../../../node_modules/.vite/apps/@parole-board/us-co-public-calendar",

  server: {
    port: 3060,
    host: "localhost",
  },

  preview: {
    port: 3061,
    host: "localhost",
  },

  plugins: [
    react({
      babel: {
        plugins: ["babel-plugin-macros", "babel-plugin-styled-components"],
      },
    }),
    tsconfigPaths({ projectDiscovery: "lazy" }),
  ],

  build: {
    outDir: "../../../dist/apps/@parole-board/us-co-public-calendar",
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },

  test: {
    globals: true,
    environment: "jsdom",
    include: ["src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    setupFiles: ["./src/setupTests.ts"],
    globalSetup: ["src/setupTestsGlobal.ts"],
    restoreMocks: true,
    mockReset: true,
    unstubEnvs: true,
    unstubGlobals: true,
    // Without this, `nx test` stays in watch mode and never exits.
    watch: false,
    reporters: ["default"],
    coverage: {
      reportsDirectory:
        "../../../coverage/apps/@parole-board/us-co-public-calendar",
      provider: "v8",
    },
  },
};

export default defineConfig(({ command }) => {
  // nx passes the build mode ("staging") to Vite as NODE_ENV, and Vite treats
  // any value but "production" as a development build: the React dev JSX
  // transform, with each source file's absolute path, ends up in the bundle.
  // Every build this config produces is a production build.
  if (command === "build") {
    process.env["NODE_ENV"] = "production";
  }
  return config;
});
