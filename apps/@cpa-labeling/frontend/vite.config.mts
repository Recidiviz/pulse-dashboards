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

export default defineConfig(({ mode }) => ({
  root: __dirname,
  // In production, always disable skip-auth regardless of shell env vars set by
  // the SOPS build plugin (which loads .env before Vite, overriding .env.production).
  define:
    mode === "production"
      ? { "import.meta.env.VITE_SKIP_AUTH": JSON.stringify("false") }
      : {},
  cacheDir: "../../../node_modules/.vite/apps/@cpa-labeling/frontend",

  plugins: [react(), tsconfigPaths({ projectDiscovery: "lazy" })],

  server: {
    port: 5173,
    host: "localhost",
    proxy: {
      // Proxy to standalone labeling backend (no path rewrite needed)
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
  },

  build: {
    outDir: "../../../dist/apps/@cpa-labeling/frontend",
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
}));
