// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import baseConfig, { esmRestrictedImports } from "../../eslint.config.mjs";

// The staff app ships everything the ~datatypes barrel exports, so faker and the
// fixture factories that use it must stay out of it. Only factory code and tests
// may import faker, ~fixture-generator or a factory module.
const FAKER_MESSAGE =
  "faker reaches production through the ~datatypes barrel. Only factory code and tests may import it.";
const FAKER_RESTRICTED_PATHS = [
  { name: "@faker-js/faker", message: FAKER_MESSAGE },
  { name: "~fixture-generator", message: FAKER_MESSAGE },
];
const FACTORY_MODULE_RESTRICTION = {
  regex: "(^|/)(factory|factories)(/|$)",
  message: FAKER_MESSAGE,
};

export default tseslint.config(
  baseConfig,
  {
    files: ["**/*.*js", "**/*.*jsx", "**/*.*ts", "**/*.*tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [...esmRestrictedImports, ...FAKER_RESTRICTED_PATHS],
          patterns: [FACTORY_MODULE_RESTRICTION],
        },
      ],
    },
  },
  // Factory code and tests replace the block above with the shared paths only.
  {
    files: [
      "**/factory/**",
      "**/factories.ts",
      "**/__tests__/**",
      "**/*.test.*",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [...esmRestrictedImports],
        },
      ],
    },
  },
);
