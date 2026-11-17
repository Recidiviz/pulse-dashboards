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

import baseConfig, {
  jiiRestrictedImports,
  reactConfig,
} from "../../../../eslint.config.mjs";

const restrictedImportPaths = [
  ...jiiRestrictedImports,
  // states that fully adopt the translation framework can also adopt this rule;
  // for now it's only here
  {
    name: "@jii/data",
    importNames: ["hydrateTemplate"],
    message: "Please use templates from @jii/translation instead of Handlebars",
  },
];

export default tseslint.config(
  baseConfig,
  reactConfig,
  {
    files: ["**/*.js", "**/*.jsx", "**/*.ts", "**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: restrictedImportPaths,
          patterns: [
            {
              group: ["pdfjs-dist", "pdfjs-dist/*"],
              message:
                "Import pdf.js from FactSheetDocument/pdfjs.ts, which first loads the polyfills the Chrome 100 tablets need",
            },
          ],
        },
      ],
    },
  },
  // pdfjs.ts and pdfjsWorker.ts are allowed to import pdfjs-dist
  {
    files: [
      "**/FactSheetDocument/pdfjs.ts",
      "**/FactSheetDocument/pdfjsWorker.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          // Repeated because this rule replaces the one above for these files, rather than adding to it
          paths: restrictedImportPaths,
        },
      ],
    },
  },
);
