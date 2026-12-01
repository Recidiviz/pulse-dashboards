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

// @ts-check

import tseslint from "typescript-eslint";

import baseConfig, {
  designSystemRestrictedImports,
} from "../../../../eslint.config.mjs";

export default tseslint.config(
  baseConfig,
  {
    files: ["**/*.*js", "**/*.*jsx", "**/*.*ts", "**/*.*tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [designSystemRestrictedImports],
        },
      ],
    },
  },
  {
    // Generic code must work for every state, so only a state's own folder
    // and the files that register the states import a us_<state> folder.
    files: ["**/*.{ts,tsx,mts,cts}"],
    ignores: ["**/us_*/**", "src/states.ts", "src/stateResidentRouters.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [designSystemRestrictedImports],
          patterns: [
            {
              regex: "(^|/)us_[a-z]{2}(/|$)",
              message:
                "Generic Time Calculation code must not import a state's us_<state> folder.",
            },
          ],
        },
      ],
    },
  },
);
