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

// The $EDITOR that rotate-keys.ts passes to sops edit. It sets the key at
// SOPS_SET_PATH, a JSON array of YAML keys, to SOPS_SET_VALUE. It fails when
// that key does not already exist, so a wrong path cannot add a new key.

import { readFileSync, writeFileSync } from "node:fs";

import { parseDocument } from "yaml";

const [file] = process.argv.slice(2);
const keys = JSON.parse(process.env["SOPS_SET_PATH"] ?? "[]");
const value = process.env["SOPS_SET_VALUE"];

if (!file || keys.length === 0 || !value) {
  console.error(
    "sops-set-editor needs a file, SOPS_SET_PATH, and SOPS_SET_VALUE",
  );
  process.exit(1);
}

const doc = parseDocument(readFileSync(file, "utf8"));
if (!doc.hasIn(keys)) {
  console.error(`The file has no ${keys.join(".")}`);
  process.exit(1);
}
doc.setIn(keys, value);
writeFileSync(file, doc.toString());
